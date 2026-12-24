/** 引擎层共享类型。本目录不依赖 React。 */

export type BeatState = 'accent' | 'normal' | 'ghost' | 'mute';
export type Denominator = 2 | 4 | 8 | 16;
export interface Meter {
  numerator: number;
  denominator: Denominator;
}
export type SwingGrid = '8th' | '16th';

export type TrackId = 'ride' | 'hihat' | 'rimshot' | 'shaker' | 'kick';
export const TRACK_IDS: readonly TrackId[] = ['ride', 'hihat', 'rimshot', 'shaker', 'kick'];

export interface GroovePreset {
  id: string;
  name: string;
  category: 'swing' | 'latin' | 'odd-modern';
  timeSignature: { numerator: number; denominator: 4 | 8 };
  bars: 1 | 2;
  stepsPerBar: number;
  swingTarget: '8th' | '16th' | 'none';
  /** 50 - 75 */
  defaultSwing: number;
  defaultBpm: number;
  description: string;
  /** 每拍包含的步数。仅在不能均分时需要，例如 7/8 的 [2, 2, 3]。 */
  grouping?: number[];
  /** 每条轨道长度 = bars * stepsPerBar，值为 0~1 的触发力度 */
  tracks: Partial<Record<TrackId, number[]>>;
}

export interface LayerVolumes {
  quarter: number;
  eighth: number;
  triplet: number;
  sixteenth: number;
}

export interface GapConfig {
  mode: 'off' | 'cycle' | 'random';
  playBars: number;
  muteBars: number;
  /** 0 - 0.8 */
  dropChance: number;
  keepFirst: boolean;
}

export interface TrainerConfig {
  enabled: boolean;
  startBpm: number;
  targetBpm: number;
  step: number;
  every: number;
  unit: 'bars' | 'seconds';
  onReach: 'hold' | 'stop';
}

/** 决定"什么时候响、响什么"的全部参数。 */
export interface TimelineSettings {
  mode: 'click' | 'groove';
  bpm: number;
  swing: number;
  swingGrid: SwingGrid;
  meter: Meter;
  beats: BeatState[];
  layers: LayerVolumes;
  /** 在网格之上叠加 Ride 摇摆律动 */
  rideOverlay: boolean;
  /** 所有点击移到每拍的 "&" */
  offbeatShift: boolean;
  /** 每 N 小节只响 1 小节（1 = 每小节都响） */
  sparseBars: 1 | 2;
  groove: GroovePreset;
  gap: GapConfig;
  trainer: TrainerConfig;
}

export type KitRole = 'accent' | 'normal' | 'sub' | 'offbeat';
export type KitId = 'jazz' | 'woodblock' | 'crisp' | 'rimshot' | 'mechanical';

export type Hit =
  | { kind: 'kit'; role: KitRole; level: number; backbeat: boolean }
  | { kind: 'track'; track: TrackId; level: number };

export interface GapStatus {
  phase: 'play' | 'gap';
  index: number;
  total: number;
}

export interface ScheduledEvent {
  time: number;
  /** 从启动开始累计的小节号 */
  barIndex: number;
  /** 节奏型内部的小节号（2 小节循环时为 0 / 1） */
  patternBar: number;
  beatIndex: number;
  beatsInBar: number;
  /** 拍内位置；0 为正拍 */
  subIndex: number;
  /** Groove 模式下在整个循环中的绝对步进，Click 模式为 -1 */
  step: number;
  state: BeatState;
  isMutedBar: boolean;
  isDropped: boolean;
  hits: Hit[];
  gap: GapStatus | null;
  /** 当前实际在播的结构，用来判断界面上的新节奏型是否已经切入 */
  key: string;
  /** 事件因线程卡顿而过期，不再发声 */
  late: boolean;
}
