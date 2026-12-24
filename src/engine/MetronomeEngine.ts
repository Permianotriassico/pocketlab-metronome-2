import { Drone, type DroneConfig } from '../synth/drone';
import { playHits, type Mix } from '../synth/kit';
import { Ticker } from './ticker';
import { Timeline } from './timeline';
import type { KitId, ScheduledEvent, TimelineSettings } from './types';
import { WakeLockManager } from './wakeLock';

export const SCHEDULE_AHEAD = 0.1;

export interface EngineSettings {
  timeline: TimelineSettings;
  kit: KitId;
  mix: Mix;
  masterVolume: number;
  drone: DroneConfig;
}

export interface EngineCallbacks {
  onPlayingChange(playing: boolean): void;
  /** 变速训练器改变了速度 */
  onBpm(bpm: number): void;
  /** 声音被系统打断且无法自动恢复，需要用户触摸屏幕 */
  onInterrupted(interrupted: boolean): void;
}

export class MetronomeEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** 每次启动新建一条总线，停止时淡出，已排程的音不会残留 */
  private bus: GainNode | null = null;
  private drone: Drone | null = null;
  private ticker: Ticker | null = null;
  private wakeLock = new WakeLockManager();
  private timeline: Timeline;
  private queue: ScheduledEvent[] = [];
  private startRequested = false;
  private interrupted = false;
  private settings: EngineSettings;
  private callbacks: EngineCallbacks;
  playing = false;

  constructor(settings: EngineSettings, callbacks: EngineCallbacks) {
    this.settings = settings;
    this.callbacks = callbacks;
    this.timeline = new Timeline(settings.timeline);
    document.addEventListener('visibilitychange', this.handleVisibility);
    // iOS 被来电等打断后，可能要等下一次触摸才允许恢复
    document.addEventListener('pointerdown', this.recover, { capture: true, passive: true });
  }

  /** 必须在用户手势内调用。 */
  start(): void {
    if (this.playing) return;
    const ctx = this.unlock();
    this.playing = true;
    this.startRequested = true;
    this.queue = [];
    this.bus = ctx.createGain();
    this.bus.connect(this.master!);
    this.ticker ??= new Ticker(this.pump);
    this.ticker.start();
    this.syncWakeLock();
    this.callbacks.onPlayingChange(true);
    this.pump();
  }

  stop(): void {
    if (!this.playing || !this.ctx) return;
    this.playing = false;
    this.startRequested = false;
    this.ticker?.stop();
    this.timeline.stop();
    this.queue = [];
    const bus = this.bus;
    this.bus = null;
    if (bus) {
      const now = this.ctx.currentTime;
      bus.gain.setValueAtTime(1, now);
      bus.gain.linearRampToValueAtTime(0, now + 0.02);
      setTimeout(() => bus.disconnect(), 800);
    }
    this.syncWakeLock();
    this.checkInterrupted();
    this.callbacks.onPlayingChange(false);
  }

  update(next: EngineSettings, restartTrainer = false): void {
    const prev = this.settings;
    this.settings = next;
    if (next.timeline !== prev.timeline || restartTrainer) {
      this.timeline.update(next.timeline, this.ctx?.currentTime ?? 0, restartTrainer);
    }
    if (this.ctx && this.master && next.masterVolume !== prev.masterVolume) {
      this.master.gain.setTargetAtTime(next.masterVolume, this.ctx.currentTime, 0.015);
    }
    if (next.drone !== prev.drone) {
      if (next.drone.enabled) this.unlock();
      this.drone?.update(next.drone);
      this.syncWakeLock();
    }
  }

  /** 取出此刻已经真正被听到的事件。 */
  drain(): ScheduledEvent[] {
    if (!this.ctx || this.queue.length === 0) return [];
    // 蓝牙耳机等输出延迟较大，画面要等声音真正出来
    const heard = this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0);
    let n = 0;
    while (n < this.queue.length && this.queue[n].time <= heard) n++;
    return n ? this.queue.splice(0, n) : [];
  }

  private unlock(): AudioContext {
    // Safari 16.4+：声明为媒体播放，静音拨片不再消音
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) {
      try {
        session.type = 'playback';
      } catch {
        // 旧实现只读，忽略
      }
    }
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor({ latencyHint: 'interactive' });
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 4;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.08;
      limiter.connect(ctx.destination);
      const master = ctx.createGain();
      master.gain.value = this.settings.masterVolume;
      master.connect(limiter);
      // 首次手势内播放一段静音，完成 iOS 解锁
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 128, ctx.sampleRate);
      silent.connect(ctx.destination);
      silent.start();
      this.ctx = ctx;
      this.master = master;
      this.drone = new Drone(ctx, master);
      ctx.addEventListener('statechange', this.handleStateChange);
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().then(this.pump, () => {});
    return this.ctx;
  }

  private pump = (): void => {
    const { ctx, bus } = this;
    if (!this.playing || !ctx || !bus || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (this.startRequested) {
      this.startRequested = false;
      this.timeline.start(now + 0.06);
    }
    const { events, bpm, stopAt } = this.timeline.advance(now, now + SCHEDULE_AHEAD);
    for (const e of events) {
      if (!e.late && e.hits.length) {
        playHits(ctx, bus, Math.max(e.time, now), e.hits, this.settings.kit, this.settings.mix);
      }
      this.queue.push(e);
    }
    // 页面隐藏时没有 rAF 消费队列，只留最近的事件
    if (this.queue.length > 256) this.queue.splice(0, this.queue.length - 64);
    if (bpm !== null) this.callbacks.onBpm(bpm);
    if (stopAt !== null && now >= stopAt) this.stop();
  };

  private syncWakeLock(): void {
    this.wakeLock.set(this.playing || this.settings.drone.enabled);
  }

  private get stalled(): boolean {
    return (this.playing || this.settings.drone.enabled) && this.ctx !== null && this.ctx.state !== 'running';
  }

  private recover = (): void => {
    if (this.stalled) void this.ctx!.resume().then(this.pump, () => {});
  };

  /** Siri、来电横幅、切换耳机等打断不一定触发页面隐藏，只能从上下文状态得知。 */
  private handleStateChange = (): void => {
    if (this.stalled && document.visibilityState === 'visible') {
      this.recover();
      // 留出自动恢复的时间，仍未恢复才提示用户
      setTimeout(this.checkInterrupted, 600);
    } else {
      this.checkInterrupted();
    }
  };

  private checkInterrupted = (): void => {
    if (this.stalled === this.interrupted) return;
    this.interrupted = this.stalled;
    this.callbacks.onInterrupted(this.interrupted);
  };

  private handleVisibility = (): void => {
    if (document.visibilityState !== 'visible') return;
    this.recover();
    setTimeout(this.checkInterrupted, 600);
    void this.wakeLock.acquire();
  };
}
