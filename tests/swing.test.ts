import { describe, expect, it } from 'vitest';
import { cellSeconds, grooveCells, grooveStepSeconds } from '../src/engine/meter';
import { swingDelayMs, swingLevel, swingPhase, swingRatioLabel } from '../src/engine/swing';
import { GROOVES } from '../src/groove/library';

const groove = (id: string) => GROOVES.find((g) => g.id === id)!;

describe('Swing 偏移', () => {
  it('50% 时所有位置保持平均', () => {
    for (const p of [0, 0.25, 0.5, 0.75]) {
      expect(swingPhase(p, 50, 1)).toBeCloseTo(p);
      expect(swingPhase(p, 50, 2)).toBeCloseTo(p);
    }
  });
  it('八分 Swing：反拍落在第一音所占的比例处', () => {
    expect(swingPhase(0.5, 66.7, 1)).toBeCloseTo(0.667);
    expect(swingPhase(0.5, 75, 1)).toBeCloseTo(0.75);
    expect(swingPhase(0, 75, 1)).toBe(0);
  });
  it('十六分 Swing：八分位置不动，只推迟两个后十六分', () => {
    expect(swingPhase(0.5, 60, 2)).toBeCloseTo(0.5);
    expect(swingPhase(0.25, 60, 2)).toBeCloseTo(0.3);
    expect(swingPhase(0.75, 60, 2)).toBeCloseTo(0.8);
  });
  it('毫秒延迟：120 BPM、三连音摇摆约为 83.5ms，十六分减半', () => {
    expect(swingDelayMs(120, 66.7, 1)).toBeCloseTo(83.5, 1);
    expect(swingDelayMs(120, 66.7, 0.5)).toBeCloseTo(41.75, 1);
    expect(swingDelayMs(120, 50, 1)).toBe(0);
  });
  it('Swing 网格按拍号落到正确的细分层', () => {
    expect(swingLevel(4, '8th')).toBe(1);
    expect(swingLevel(4, '16th')).toBe(2);
    expect(swingLevel(2, '8th')).toBe(2);
    expect(swingLevel(8, '16th')).toBe(1);
  });
  it('比例文字', () => {
    expect(swingRatioLabel(66.7)).toContain('2:1');
    expect(swingRatioLabel(50)).toContain('1:1');
  });
});

describe('拍号与步进时长', () => {
  it('12/8 每步为附点四分拍的三分之一', () => {
    const g = groove('afro-68');
    expect(grooveStepSeconds(g, 115)).toBeCloseTo(60 / 115 / 3, 10);
    expect(grooveCells(g)).toEqual([3, 3, 3, 3]);
  });
  it('7/8 的 BPM 按四分音符计，每步半拍', () => {
    expect(grooveStepSeconds(groove('seven-223'), 140)).toBeCloseTo(30 / 140, 10);
    expect(grooveCells(groove('seven-322'))).toEqual([3, 2, 2]);
  });
  it('十六分网格每拍 4 步', () => {
    expect(grooveCells(groove('neo-soul'))).toEqual([4, 4, 4, 4]);
    expect(grooveStepSeconds(groove('neo-soul'), 92)).toBeCloseTo(15 / 92, 10);
  });
  it('点击网格：6/8 按附点拍，7/8 按四分拍，2/2 按二分拍', () => {
    expect(cellSeconds({ numerator: 6, denominator: 8 }, 60)).toBeCloseTo(1 / 3);
    expect(cellSeconds({ numerator: 7, denominator: 8 }, 60)).toBeCloseTo(0.5);
    expect(cellSeconds({ numerator: 2, denominator: 2 }, 60)).toBeCloseTo(1);
  });
});
