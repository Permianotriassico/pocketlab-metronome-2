import { describe, expect, it } from 'vitest';
import type { GapConfig, TrainerConfig } from '../src/engine/types';
import { gapStatus, shouldDropBeat } from '../src/practice/gap';
import { trainerRebase, trainerStart, trainerTick } from '../src/practice/speedTrainer';
import { TapTempo, bpmFromIntervals } from '../src/practice/tapTempo';

const gap = (p: Partial<GapConfig>): GapConfig => ({ mode: 'cycle', playBars: 3, muteBars: 1, dropChance: 0.5, keepFirst: true, ...p });

describe('Gap Click', () => {
  it('响 3 静 1：第 4、8 小节静音，进度正确', () => {
    const seq = Array.from({ length: 8 }, (_, i) => gapStatus(gap({}), i)!);
    expect(seq.map((s) => s.phase)).toEqual(['play', 'play', 'play', 'gap', 'play', 'play', 'play', 'gap']);
    expect(seq[1]).toEqual({ phase: 'play', index: 2, total: 3 });
    expect(seq[3]).toEqual({ phase: 'gap', index: 1, total: 1 });
  });
  it('关闭或随机模式没有小节进度', () => {
    expect(gapStatus(gap({ mode: 'off' }), 3)).toBeNull();
    expect(gapStatus(gap({ mode: 'random' }), 3)).toBeNull();
  });
  it('随机丢拍按概率判定', () => {
    const c = gap({ mode: 'random', keepFirst: false });
    expect(shouldDropBeat(c, 0, () => 0.49)).toBe(true);
    expect(shouldDropBeat(c, 0, () => 0.5)).toBe(false);
    expect(shouldDropBeat({ ...c, dropChance: 0 }, 1, () => 0)).toBe(false);
  });
  it('强制保留第 1 拍', () => {
    const c = gap({ mode: 'random', dropChance: 0.8 });
    expect(shouldDropBeat(c, 0, () => 0)).toBe(false);
    expect(shouldDropBeat(c, 1, () => 0)).toBe(true);
  });
});

describe('Tap Tempo', () => {
  const tapAll = (times: number[]) => {
    const t = new TapTempo();
    return times.map((x) => t.tap(x)).at(-1)!;
  };
  it('均匀点击得到准确速度', () => {
    const r = tapAll([0, 500, 1000, 1500, 2000]);
    expect(r.bpm).toBeCloseTo(120);
    expect(r.count).toBe(5);
  });
  it('剔除漏点一拍造成的离群间隔', () => {
    expect(tapAll([0, 500, 1000, 2000, 2500, 3000]).bpm).toBeCloseTo(120);
  });
  it('轻微抖动被平均', () => {
    expect(bpmFromIntervals([490, 512, 497, 503])!).toBeGreaterThan(118);
    expect(bpmFromIntervals([490, 512, 497, 503])!).toBeLessThan(122);
  });
  it('间隔超过 2.5s 重新开始', () => {
    const r = tapAll([0, 500, 1000, 3600]);
    expect(r).toEqual({ count: 1, bpm: null });
  });
  it('只保留最近 8 个间隔', () => {
    const slow = Array.from({ length: 10 }, (_, i) => i * 600);
    const fast = Array.from({ length: 8 }, (_, i) => 5400 + (i + 1) * 500);
    expect(tapAll([...slow, ...fast]).bpm).toBeCloseTo(120);
  });
  it('中途明显换速时迅速跟上', () => {
    expect(tapAll([0, 1000, 2000, 3000, 3500, 4000]).bpm).toBeCloseTo(120);
  });
  it('忽略触屏抖动造成的重复触发', () => {
    expect(tapAll([0, 40, 500, 1000]).bpm).toBeCloseTo(120);
  });
});

describe('Speed Trainer', () => {
  const cfg: TrainerConfig = { enabled: true, startBpm: 100, targetBpm: 105, step: 2, every: 4, unit: 'bars', onReach: 'stop' };
  it('每 4 小节加 2，最后一步不越过目标', () => {
    let s = trainerStart(cfg, 0);
    const bpms: number[] = [];
    for (let bar = 0; bar <= 16; bar++) {
      s = trainerTick(cfg, s, bar);
      if (bar % 4 === 0) bpms.push(s.bpm);
    }
    expect(bpms).toEqual([100, 102, 104, 105, 105]);
  });
  it('在目标速度停留满一个周期后才算完成', () => {
    let s = trainerStart(cfg, 0);
    for (let bar = 0; bar <= 15; bar++) s = trainerTick(cfg, s, bar);
    expect(s.finished).toBe(false);
    expect(trainerTick(cfg, s, 16).finished).toBe(true);
  });
  it('一次跨越多个周期（例如从后台恢复）', () => {
    expect(trainerTick(cfg, trainerStart(cfg, 0), 9).bpm).toBe(104);
  });
  it('支持递减', () => {
    const down = { ...cfg, startBpm: 100, targetBpm: 90, step: 5 };
    expect(trainerTick(down, trainerStart(down, 0), 4).bpm).toBe(95);
  });
  it('手动改速度后从新速度继续', () => {
    const s = trainerRebase(90, 3);
    expect(trainerTick(cfg, s, 6).bpm).toBe(90);
    expect(trainerTick(cfg, s, 7).bpm).toBe(92);
  });
});
