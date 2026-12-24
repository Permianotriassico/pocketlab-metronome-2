import type { GroovePreset, SwingGrid } from './types';

export const SWING_MIN = 50;
export const SWING_MAX = 75;

/**
 * Swing 作用在格子的哪一层：
 * 1 = 格子对半（四分格里的八分），2 = 格子四等分（四分格里的十六分）。
 * 八分/十六分为一格时，能摇摆的最粗一层就是格内对半，因此固定为 1。
 */
export function swingLevel(denominator: number, grid: SwingGrid): 1 | 2 {
  const note = grid === '8th' ? 8 : 16;
  const level = Math.log2(note / denominator);
  return level <= 1 ? 1 : 2;
}

/**
 * 把一个二等分/四等分位置（0、.25、.5、.75）映射为加入 Swing 后的格内相位。
 * swing 为第一音占一对音的百分比：50 = 平均，66.7 ≈ 2:1 三连音。
 */
export function swingPhase(phase: number, swing: number, level: 1 | 2): number {
  const s = swing / 100;
  const warp = (p: number) => (p < 0.5 ? p * 2 * s : s + (p - 0.5) * 2 * (1 - s));
  if (level === 1) return warp(phase);
  const half = phase < 0.5 ? 0 : 0.5;
  return half + warp((phase - half) * 2) / 2;
}

/** 反拍相对平均八分（或十六分）推迟的毫秒数。pairBeats 为这对音占的拍数。 */
export function swingDelayMs(bpm: number, swing: number, pairBeats: number): number {
  return (60000 / bpm) * pairBeats * (swing / 100 - 0.5);
}

/** 用中文描述比例，例如 "2:1 三连音"。 */
export function swingRatioLabel(swing: number): string {
  if (swing <= 50) return '1:1 平均';
  const r = swing / (100 - swing);
  if (Math.abs(swing - 66.7) < 0.3) return '≈ 2:1 三连音';
  if (swing === 75) return '3:1 附点';
  return `≈ ${r.toFixed(2)}:1`;
}

/** 节奏型实际使用的 Swing 网格；null 表示固定直拍。 */
export function grooveSwingGrid(g: GroovePreset, grid: SwingGrid, stepsInBeat: number): SwingGrid | null {
  if (g.swingTarget === 'none') return null;
  if (stepsInBeat === 2) return '8th';
  if (stepsInBeat === 4) return grid;
  return null;
}
