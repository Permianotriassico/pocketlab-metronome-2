import { describe, expect, it } from 'vitest';
import { GROOVES } from '../src/groove/library';
import { BUILTIN_PRESETS } from '../src/practice/presets';
import { DEFAULT_SETTINGS, normalizeBpm, sanitizeGroove, sanitizePreset, sanitizeSettings } from '../src/state/settings';
import { droneFrequency } from '../src/synth/drone';

describe('设置校验', () => {
  it('合法设置经 JSON 往返后不变', () => {
    expect(sanitizeSettings(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)))).toEqual(DEFAULT_SETTINGS);
    for (const g of GROOVES) expect(sanitizeGroove(JSON.parse(JSON.stringify(g)))).toEqual(g);
  });
  it('异常数据回落到安全范围', () => {
    const s = sanitizeSettings({ timeline: { bpm: 99999, meter: { numerator: 40, denominator: 3 }, beats: 'x', gap: { playBars: -3 } }, kit: 'nope' });
    expect(s.timeline.bpm).toBe(400);
    expect(s.timeline.meter).toEqual({ numerator: 16, denominator: 4 });
    expect(s.timeline.beats).toHaveLength(16);
    expect(s.timeline.gap.playBars).toBe(1);
    expect(s.kit).toBe('woodblock');
    expect(sanitizePreset({ name: 'x' })).toBeNull();
    expect(sanitizeGroove({ id: 'x' })).toBeNull();
  });
  it('半速再倍速回到原值', () => {
    expect(normalizeBpm(normalizeBpm(135 / 2) * 2)).toBe(135);
  });
  it('内置 5 个练习预设', () => {
    expect(BUILTIN_PRESETS.map((p) => p.timeline.bpm)).toEqual([130, 120, 220, 170, 66]);
  });
  it('持续音频率随 A4 校准', () => {
    expect(droneFrequency(9, 4, 440)).toBe(440);
    expect(droneFrequency(0, 2, 440)).toBeCloseTo(65.41, 2);
    expect(droneFrequency(9, 3, 432)).toBe(216);
  });
});
