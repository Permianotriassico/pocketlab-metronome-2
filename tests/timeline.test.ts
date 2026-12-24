import { describe, expect, it } from 'vitest';
import { Timeline } from '../src/engine/timeline';
import type { ScheduledEvent, TimelineSettings } from '../src/engine/types';
import { GROOVES, stepLevel } from '../src/groove/library';
import { DEFAULT_TIMELINE } from '../src/state/settings';
import { templatePatch } from '../src/practice/templates';

const settings = (p: Partial<TimelineSettings> = {}): TimelineSettings => ({ ...DEFAULT_TIMELINE, ...p });
const withGroove = (id: string, p: Partial<TimelineSettings> = {}) => {
  const g = GROOVES.find((x) => x.id === id)!;
  return settings({ mode: 'groove', groove: g, bpm: g.defaultBpm, swing: g.defaultSwing, swingGrid: g.swingTarget === '16th' ? '16th' : '8th', ...p });
};

/** 模拟 25ms 调度脉冲，从 from 运行到 to。 */
function run(tl: Timeline, from: number, to: number, onTick?: (now: number) => void): ScheduledEvent[] {
  const out: ScheduledEvent[] = [];
  for (let n = 0; ; n++) {
    const now = from + n * 0.025;
    if (now >= to) return out;
    onTick?.(now);
    out.push(...tl.advance(now, now + 0.1).events);
  }
}
function play(s: TimelineSettings, seconds: number, random?: () => number): ScheduledEvent[] {
  const tl = new Timeline(s, random);
  tl.start(0);
  return run(tl, 0, seconds).filter((e) => e.time < seconds);
}
const beats = (ev: ScheduledEvent[]) => ev.filter((e) => e.subIndex === 0);
const audible = (ev: ScheduledEvent[]) => ev.filter((e) => e.hits.length);

describe('时间轴', () => {
  it('十分钟无累积漂移', () => {
    const ev = beats(play(settings({ bpm: 137 }), 600));
    const last = ev.length - 1;
    expect(ev[last].time).toBeCloseTo((last * 60) / 137, 6);
  });

  it('播放中改速度：相位连续，不跳拍也不连发', () => {
    const tl = new Timeline(settings({ bpm: 60 }));
    tl.start(0);
    const ev = run(tl, 0, 3, (now) => {
      if (Math.abs(now - 0.5) < 1e-9) tl.update(settings({ bpm: 240 }), now);
    });
    // 0.5s 时走完半拍，剩下半拍按 240 BPM 走 0.125s
    expect(ev[1].time).toBeCloseTo(0.625, 6);
    expect(ev[2].time).toBeCloseTo(0.875, 6);
  });

  it('播放中打开细分层不会补响已过去的位置', () => {
    const tl = new Timeline(settings({ bpm: 60 }));
    tl.start(0);
    const on = settings({ bpm: 60, layers: { quarter: 1, eighth: 1, triplet: 0, sixteenth: 1 } });
    const ev = run(tl, 0, 1.5, (now) => {
      if (Math.abs(now - 0.6) < 1e-9) tl.update(on, now);
    });
    expect(ev.filter((e) => !e.late).map((e) => e.time)).toEqual([0, 0.75, 1, 1.25, 1.5]);
  });

  it('游标越过后才打开的细分位置直接跳过', () => {
    const tl = new Timeline(settings({ bpm: 60, layers: { quarter: 1, eighth: 1, triplet: 0, sixteenth: 0 } }));
    tl.start(0);
    const on = settings({ bpm: 60, layers: { quarter: 1, eighth: 1, triplet: 0, sixteenth: 1 } });
    const ev = run(tl, 0, 1, (now) => {
      if (Math.abs(now - 0.45) < 1e-9) tl.update(on, now);
    });
    expect(ev.map((e) => e.time)).toEqual([0, 0.5, 0.75, 1]);
  });

  it('后台挂起 10 秒后重同步，不会爆发积压的节拍', () => {
    const tl = new Timeline(settings({ bpm: 200, layers: { quarter: 1, eighth: 1, triplet: 0, sixteenth: 1 } }));
    tl.start(0);
    run(tl, 0, 1);
    const { events } = tl.advance(11, 11.1);
    expect(events.length).toBeLessThanOrEqual(2);
    expect(events.every((e) => e.time >= 11)).toBe(true);
  });

  it('短暂卡顿时跳过过期的声音，但保持时间轴', () => {
    const tl = new Timeline(settings({ bpm: 300, layers: { quarter: 1, eighth: 1, triplet: 0, sixteenth: 0 } }));
    tl.start(0);
    tl.advance(0, 0.1);
    const { events } = tl.advance(0.45, 0.55);
    expect(events.filter((e) => !e.late).map((e) => e.time)).toEqual([0.5]);
  });

  it('反拍移位随 Swing 移动，正拍不发声', () => {
    const ev = audible(play(settings({ bpm: 60, swing: 66.7, ...templatePatch('offbeat', settings()) }), 2));
    expect(ev.map((e) => e.time)).toEqual([expect.closeTo(0.667, 6), expect.closeTo(1.667, 6)]);
  });

  it('2&4 模板只在 2、4 拍发声，叠加 Ride 后每拍都有', () => {
    const base = settings({ bpm: 60, swing: 60, ...templatePatch('two-four', settings()) });
    expect(audible(play(base, 4)).map((e) => e.beatIndex)).toEqual([1, 3]);
    const ride = audible(play({ ...base, rideOverlay: true }, 4));
    expect(ride.map((e) => +e.time.toFixed(3))).toEqual([0, 1, 1.6, 2, 3, 3.6]);
  });

  it('每 2 小节只听 1 拍', () => {
    const ev = audible(play(settings({ bpm: 240, ...templatePatch('every-two', settings()) }), 4));
    expect(ev.map((e) => e.time)).toEqual([0, expect.closeTo(2, 6)]);
  });

  it('变速训练器在小节线上变速，完成后给出停止时间', () => {
    const tl = new Timeline(settings({
      bpm: 90, trainer: { enabled: true, startBpm: 120, targetBpm: 240, step: 120, every: 1, unit: 'bars', onReach: 'stop' },
    }));
    tl.start(0);
    const seen: number[] = [];
    let stop: number | null = null;
    for (let now = 0; now < 5; now += 0.025) {
      const r = tl.advance(now, now + 0.1);
      if (r.bpm) seen.push(r.bpm);
      stop = r.stopAt;
    }
    expect(seen).toContain(240);
    expect(stop).toBeCloseTo(3, 6); // 120 BPM 一小节 2s，加 240 BPM 一小节 1s
  });
});

describe('节奏型', () => {
  it('17 个内置节奏型的轨道长度与步进都合法', () => {
    expect(GROOVES).toHaveLength(17);
    expect(new Set(GROOVES.map((g) => g.id)).size).toBe(17);
    for (const g of GROOVES) {
      for (const t of Object.values(g.tracks)) {
        expect(t).toHaveLength(g.bars * g.stepsPerBar);
        expect(t.every((v) => v >= 0 && v <= 1)).toBe(true);
      }
    }
  });

  it('2 小节 Clave 跨小节循环：3-2 | 2-3 位置正确并回到开头', () => {
    const steps = (id: string) => {
      const s = withGroove(id);
      const bar = (4 * 60) / s.bpm;
      return play(s, bar * 4 - 0.01)
        .filter((e) => e.hits.some((h) => h.kind === 'track' && h.track === 'rimshot'))
        .map((e) => `${e.barIndex}/${e.patternBar}:${e.step}`);
    };
    expect(steps('son-32')).toEqual([
      '0/0:0', '0/0:3', '0/0:6', '1/1:10', '1/1:12', '2/0:0', '2/0:3', '2/0:6', '3/1:10', '3/1:12',
    ]);
    expect(steps('son-23').slice(0, 5)).toEqual(['0/0:2', '0/0:4', '1/1:8', '1/1:11', '1/1:14']);
  });

  it('八分 Swing 与十六分 Swing 的绝对时间', () => {
    const swing = play(withGroove('classic-swing', { bpm: 60, swing: 63 }), 2);
    expect(swing.map((e) => +e.time.toFixed(4))).toEqual([0, 0.63, 1, 1.63]);
    const neo = play(withGroove('neo-soul', { bpm: 60, swing: 59 }), 1);
    expect(neo.map((e) => +e.time.toFixed(4))).toEqual([0, 0.295, 0.5, 0.795]);
  });

  it('12/8 与 7/8 的小节长度', () => {
    const afro = play(withGroove('afro-68'), 5);
    expect(afro[12].time).toBeCloseTo((4 * 60) / 115, 6);
    const seven = play(withGroove('seven-223'), 5);
    expect(seven[7].time).toBeCloseTo((3.5 * 60) / 140, 6);
    expect(seven.slice(0, 7).map((e) => e.beatIndex)).toEqual([0, 0, 1, 1, 2, 2, 2]);
  });

  it('Gap 作用于节奏型：第 4 小节全静音，进度指示保留', () => {
    const s = withGroove('bossa-32', { gap: { ...DEFAULT_TIMELINE.gap, mode: 'cycle', playBars: 3, muteBars: 1 } });
    const ev = play(s, ((4 * 60) / s.bpm) * 4 - 0.01);
    const bar4 = ev.filter((e) => e.barIndex === 3);
    expect(bar4).toHaveLength(8);
    expect(bar4.every((e) => e.isMutedBar && e.hits.length === 0)).toBe(true);
    expect(ev.filter((e) => e.barIndex === 2).every((e) => e.hits.length > 0)).toBe(true);
  });

  it('随机丢拍以拍为单位作用于节奏型，并保留第 1 拍', () => {
    const s = withGroove('classic-swing', { gap: { ...DEFAULT_TIMELINE.gap, mode: 'random', dropChance: 0.8 } });
    const ev = play(s, ((4 * 60) / s.bpm) * 2 - 0.01, () => 0);
    expect(new Set(audible(ev).map((e) => e.beatIndex))).toEqual(new Set([0]));
  });

  it('切换节奏型在下一小节对齐，新节奏型从第 1 小节开始', () => {
    const tl = new Timeline(withGroove('son-32', { bpm: 120 }));
    tl.start(0);
    const ev = run(tl, 0, 4, (now) => {
      if (Math.abs(now - 0.7) < 1e-9) tl.update(withGroove('jazz-waltz', { bpm: 180 }), now);
    });
    const first = ev.find((e) => e.key.includes('waltz'))!;
    expect(first.time).toBeCloseTo(2, 6);
    expect(first.step).toBe(0);
    const next = beats(ev.filter((e) => e.key.includes('waltz')))[1];
    expect(next.time - first.time).toBeCloseTo(60 / 180, 6);
  });

  it('Ride 力度分为三级', () => {
    expect([1, 0.8, 0.45, 0].map(stepLevel)).toEqual(['accent', 'normal', 'ghost', 'off']);
  });
});
