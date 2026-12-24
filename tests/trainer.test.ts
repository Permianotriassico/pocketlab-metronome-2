import { describe, expect, it } from 'vitest';
import { Timeline } from '../src/engine/timeline';
import type { TimelineSettings, TrainerConfig } from '../src/engine/types';
import { DEFAULT_TIMELINE } from '../src/state/settings';

/** 4/4、起始 120 BPM：第一档每小节 2 秒。像应用一样把训练器给出的速度写回设置。 */
class Session {
  bpm = 120;
  changes: number[] = [];
  private cfg: TrainerConfig;
  private tl: Timeline;
  private tick = 0;

  constructor(p: Partial<TrainerConfig>) {
    this.cfg = { enabled: true, startBpm: 120, targetBpm: 200, step: 5, every: 4, unit: 'bars', onReach: 'hold', ...p };
    this.tl = new Timeline(this.settings());
    this.tl.start(0);
  }
  private settings(): TimelineSettings {
    return { ...DEFAULT_TIMELINE, bpm: this.bpm, trainer: this.cfg };
  }
  runTo(seconds: number): number[] {
    this.changes = [];
    for (; this.tick * 0.025 < seconds; this.tick++) {
      const now = this.tick * 0.025;
      const { bpm } = this.tl.advance(now, now + 0.1);
      if (bpm !== null) this.changes.push((this.bpm = bpm));
    }
    return this.changes;
  }
  change(p: Partial<TrainerConfig>, restart = false): void {
    this.cfg = { ...this.cfg, ...p };
    this.tl.update(this.settings(), this.tick * 0.025, restart);
  }
  stall(seconds: number): void {
    this.tick += Math.round(seconds / 0.025);
  }
}

describe('变速训练器运行中的变化', () => {
  it('缩短周期不会把旧进度一次补跳', () => {
    const s = new Session({ every: 16 });
    s.runTo(21);
    s.change({ every: 2 });
    expect(s.runTo(26)).toEqual([125]);
  });
  it('小节改按秒：从切换时重新计时', () => {
    const s = new Session({ every: 16 });
    s.runTo(12);
    s.change({ unit: 'seconds', every: 5 });
    expect(s.runTo(16)).toEqual([]);
    expect(s.runTo(18)).toEqual([125]);
  });
  it('秒改按小节：不会停住不动', () => {
    const s = new Session({ unit: 'seconds', every: 60 });
    s.runTo(41);
    s.change({ unit: 'bars', every: 2 });
    expect(s.runTo(46)).toEqual([125]);
  });
  it('保持在目标速度很久之后，调高目标仍能继续', () => {
    const s = new Session({ targetBpm: 125, every: 1 });
    expect(s.runTo(20)).toEqual([125]);
    s.change({ targetBpm: 135 });
    expect(s.runTo(30)).toEqual([130, 135]);
  });
  it('卡住 60 秒后恢复，不补跳', () => {
    const s = new Session({ unit: 'seconds', every: 10 });
    s.runTo(5);
    s.stall(60);
    expect(s.runTo(68)).toEqual([]);
    expect(s.runTo(72)).toEqual([125]);
  });
  it('载入预设时从新的起始速度重新开始', () => {
    const s = new Session({ every: 1 });
    s.runTo(5);
    s.change({ startBpm: 60 }, true);
    expect(s.runTo(8)[0]).toBe(60);
  });
});
