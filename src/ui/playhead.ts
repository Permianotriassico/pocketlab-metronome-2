import { useSyncExternalStore } from 'react';
import { cellSeconds } from '../engine/meter';
import type { BeatState, GapStatus, ScheduledEvent } from '../engine/types';
import { engine, getState } from '../state/store';

/** 画面上"此刻"的状态。只由 rAF 循环写入，与声音对齐。 */
export interface Playhead {
  running: boolean;
  /** 当前所在拍；静音小节且关闭视觉提示时为 -1（全暗） */
  beat: number;
  beatsInBar: number;
  step: number;
  /** 步进矩阵应当显示到哪一步；盲打时冻结，翻页不会泄露小节线 */
  viewStep: number;
  bar: number;
  /** 最近一次击发的拍，以及递增的计数（用来重启动画） */
  hitBeat: number;
  hitCount: number;
  /** 当前拍自身的状态，与是否击发无关 */
  beatState: BeatState;
  /** 当前拍处于静音（小节静音或随机丢拍） */
  silent: boolean;
  gap: GapStatus | null;
  key: string;
  flashCount: number;
  flashKind: 'accent' | 'normal' | 'gap';
}

const IDLE: Playhead = {
  running: false, beat: -1, beatsInBar: 0, step: -1, viewStep: -1, bar: -1, hitBeat: -1, hitCount: 0,
  beatState: 'mute', silent: false, gap: null, key: '', flashCount: 0, flashKind: 'normal',
};

let head = IDLE;
const listeners = new Set<() => void>();
let raf = 0;

/** 闪光不超过每秒 3 次，超过时只闪每小节第 1 拍（光敏安全）。 */
const FLASH_MIN_MS = 334;
let lastFlash = 0;

function reduce(h: Playhead, e: ScheduledEvent): Playhead {
  const { gapVisualHint, timeline } = getState().settings;
  const silent = e.isMutedBar || e.isDropped;
  const dark = silent && !gapVisualHint;
  const onBeat = e.subIndex === 0;
  const isHit = e.hits.length > 0 || (silent && !dark && onBeat);
  const next: Playhead = {
    ...h,
    running: true,
    beat: dark ? -1 : e.beatIndex,
    beatsInBar: e.beatsInBar,
    step: dark ? -1 : e.step,
    viewStep: dark ? h.viewStep : e.step,
    bar: dark ? h.bar : e.barIndex,
    beatState: onBeat ? e.state : h.beatState,
    silent,
    gap: e.gap,
    key: e.key,
  };
  if (isHit) {
    next.hitBeat = e.beatIndex;
    next.hitCount = h.hitCount + 1;
  }
  const flashes = onBeat ? isHit || timeline.mode === 'groove' : timeline.offbeatShift && isHit;
  if (flashes && !dark) {
    const now = performance.now();
    const beatMs = timeline.mode === 'click' ? cellSeconds(timeline.meter, timeline.bpm) * 1000 : 60000 / timeline.bpm;
    if ((beatMs >= FLASH_MIN_MS || e.beatIndex === 0) && now - lastFlash >= FLASH_MIN_MS - 20) {
      lastFlash = now;
      next.flashCount = h.flashCount + 1;
      next.flashKind = silent ? 'gap' : e.beatIndex === 0 || e.state === 'accent' ? 'accent' : 'normal';
    }
  }
  return next;
}

function frame(): void {
  if (!engine.playing) {
    raf = 0;
    head = { ...IDLE, hitCount: head.hitCount, flashCount: head.flashCount };
    listeners.forEach((l) => l());
    return;
  }
  const events = engine.drain();
  if (events.length) {
    head = events.reduce(reduce, head);
    listeners.forEach((l) => l());
  }
  raf = requestAnimationFrame(frame);
}

/** 播放开始时调用；停止后循环自行结束。 */
export function followPlayback(): void {
  if (!raf) raf = requestAnimationFrame(frame);
}

export function usePlayhead<T extends string | number | boolean>(selector: (h: Playhead) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => selector(head),
  );
}
