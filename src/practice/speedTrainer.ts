import type { TrainerConfig } from '../engine/types';

export interface TrainerState {
  bpm: number;
  /** 上一次变速（或开始）时的进度：小节数或秒数 */
  anchor: number;
  /** 已在目标速度停留满一个周期（仅“到达后停止”） */
  finished: boolean;
}

export function trainerStart(cfg: TrainerConfig, now: number): TrainerState {
  return { bpm: cfg.startBpm, anchor: now, finished: false };
}

/** 训练途中手动改速度：从新速度继续递增，并重新计一个完整周期。 */
export function trainerRebase(bpm: number, now: number): TrainerState {
  return { bpm, anchor: now, finished: false };
}

/** 推进训练器。now 与 anchor 同单位；一次可跨越多个周期。 */
export function trainerTick(cfg: TrainerConfig, state: TrainerState, now: number): TrainerState {
  const period = Math.max(1, cfg.every);
  const periods = Math.floor((now - state.anchor) / period + 1e-6);
  if (periods <= 0 || state.finished) return state;
  const dir = Math.sign(cfg.targetBpm - state.bpm);
  const distance = Math.abs(cfg.targetBpm - state.bpm);
  const step = Math.max(0.1, Math.abs(cfg.step));
  const needed = Math.ceil(distance / step - 1e-9);
  const applied = Math.min(periods, needed);
  const bpm = applied === needed ? cfg.targetBpm : state.bpm + dir * step * applied;
  return {
    bpm: Math.round(bpm * 10) / 10,
    anchor: state.anchor + periods * period,
    // “到达后保持”永不结束，之后调高目标还能继续变速
    finished: cfg.onReach === 'stop' && periods > needed,
  };
}
