import type { BeatState, GroovePreset, Meter } from './types';

/** 6/8、9/8、12/8 这类复拍子：BPM 指附点拍，一拍含 3 格。 */
export function isCompound(m: { numerator: number; denominator: number }): boolean {
  return m.denominator >= 8 && m.numerator > 3 && m.numerator % 3 === 0;
}

/** 一个网格格子等于多少个 BPM 拍。 */
export function cellBeats(m: { numerator: number; denominator: number }): number {
  if (isCompound(m)) return 1 / 3;
  if (m.denominator === 2) return 1; // 二分音符为一拍
  return 4 / m.denominator;
}

export function bpmUnit(m: { numerator: number; denominator: number }): 'half' | 'quarter' | 'dotted-quarter' | 'dotted-eighth' {
  if (isCompound(m)) return m.denominator === 8 ? 'dotted-quarter' : 'dotted-eighth';
  return m.denominator === 2 ? 'half' : 'quarter';
}

export function cellSeconds(m: Meter, bpm: number): number {
  return (60 / bpm) * cellBeats(m);
}

/** 节奏型每一步等于多少个 BPM 拍。 */
export function grooveStepBeats(g: GroovePreset): number {
  return (cellBeats(g.timeSignature) * g.timeSignature.numerator) / g.stepsPerBar;
}

export function grooveStepSeconds(g: GroovePreset, bpm: number): number {
  return (60 / bpm) * grooveStepBeats(g);
}

/** 节奏型每拍的步数，例如 4/4 八分网格为 [2,2,2,2]，12/8 为 [3,3,3,3]。 */
export function grooveCells(g: GroovePreset): number[] {
  if (g.grouping && g.grouping.reduce((a, b) => a + b, 0) === g.stepsPerBar) return g.grouping;
  const perBeat = Math.round(1 / grooveStepBeats(g));
  if (perBeat >= 1 && g.stepsPerBar % perBeat === 0) {
    return Array.from({ length: g.stepsPerBar / perBeat }, () => perBeat);
  }
  return Array.from({ length: g.stepsPerBar }, () => 1);
}

const GROUPINGS: Record<number, number[][]> = {
  5: [[3, 2], [2, 3]],
  6: [[3, 3], [2, 2, 2]],
  7: [[2, 2, 3], [3, 2, 2], [2, 3, 2]],
  8: [[4, 4], [3, 3, 2], [3, 2, 3], [2, 3, 3]],
  9: [[3, 3, 3], [2, 2, 2, 3], [3, 2, 2, 2]],
  10: [[3, 3, 2, 2], [5, 5], [3, 2, 3, 2]],
  11: [[3, 3, 3, 2], [2, 2, 3, 2, 2], [3, 3, 2, 3]],
  12: [[3, 3, 3, 3], [4, 4, 4], [3, 3, 2, 2, 2]],
  13: [[3, 3, 3, 2, 2], [3, 2, 3, 2, 3]],
  14: [[2, 2, 3, 2, 2, 3], [3, 3, 3, 3, 2]],
  15: [[3, 3, 3, 3, 3], [4, 4, 4, 3]],
  16: [[4, 4, 4, 4], [3, 3, 4, 3, 3], [3, 3, 3, 3, 4]],
};

export function groupingsFor(numerator: number): number[][] {
  return GROUPINGS[numerator] ?? [];
}

/** 每组第一格为重音，其余为常规。 */
export function beatsFromGrouping(grouping: number[]): BeatState[] {
  return grouping.flatMap((n) =>
    Array.from({ length: n }, (_, i): BeatState => (i === 0 ? 'accent' : 'normal')),
  );
}

export function defaultBeats(m: Meter): BeatState[] {
  if (isCompound(m)) return beatsFromGrouping(Array.from({ length: m.numerator / 3 }, () => 3));
  const g = m.denominator >= 8 ? groupingsFor(m.numerator)[0] : undefined;
  if (g) return beatsFromGrouping(g);
  return Array.from({ length: m.numerator }, (_, i): BeatState => (i === 0 ? 'accent' : 'normal'));
}

const CYCLE: BeatState[] = ['accent', 'normal', 'ghost', 'mute'];
export function nextBeatState(s: BeatState): BeatState {
  return CYCLE[(CYCLE.indexOf(s) + 1) % CYCLE.length];
}
