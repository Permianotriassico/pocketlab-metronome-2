import type { GapConfig, GapStatus } from '../engine/types';

/** 循环静音：给出从循环起点算起第 bar 小节的状态。 */
export function gapStatus(cfg: GapConfig, bar: number): GapStatus | null {
  if (cfg.mode !== 'cycle') return null;
  const len = cfg.playBars + cfg.muteBars;
  const pos = ((bar % len) + len) % len;
  return pos < cfg.playBars
    ? { phase: 'play', index: pos + 1, total: cfg.playBars }
    : { phase: 'gap', index: pos - cfg.playBars + 1, total: cfg.muteBars };
}

/** 随机丢拍：判定某一拍是否静音。 */
export function shouldDropBeat(cfg: GapConfig, beatIndex: number, random: () => number): boolean {
  if (cfg.mode !== 'random') return false;
  if (cfg.keepFirst && beatIndex === 0) return false;
  return random() < cfg.dropChance;
}
