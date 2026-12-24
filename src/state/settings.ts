import { GROOVES } from '../groove/library';
import { cellBeats, defaultBeats } from '../engine/meter';
import { SWING_MAX, SWING_MIN } from '../engine/swing';
import {
  TRACK_IDS,
  type BeatState,
  type Denominator,
  type GroovePreset,
  type KitId,
  type TimelineSettings,
  type TrackId,
} from '../engine/types';
import type { DroneConfig } from '../synth/drone';
import { KITS, type Mix } from '../synth/kit';

export const BPM_MIN = 20;
export const BPM_MAX = 400;

export interface Settings {
  timeline: TimelineSettings;
  kit: KitId;
  mix: Mix;
  masterVolume: number;
  drone: DroneConfig;
  /** 静音小节是否保留微弱的视觉提示 */
  gapVisualHint: boolean;
}

/** 练习预设保存全部练习参数；主音量跟设备走，不进预设。 */
export type PresetSettings = Omit<Settings, 'masterVolume'>;

export interface PracticePreset {
  id: string;
  name: string;
  settings: PresetSettings;
}

export const DEFAULT_MIX: Mix = {
  ride: { volume: 0.8, muted: false },
  hihat: { volume: 0.8, muted: false },
  rimshot: { volume: 0.7, muted: false },
  shaker: { volume: 0.65, muted: false },
  kick: { volume: 0.5, muted: false },
};

export const DEFAULT_TIMELINE: TimelineSettings = {
  mode: 'click',
  bpm: 120,
  swing: 50,
  swingGrid: '8th',
  meter: { numerator: 4, denominator: 4 },
  beats: ['accent', 'normal', 'normal', 'normal'],
  layers: { quarter: 1, eighth: 0, triplet: 0, sixteenth: 0 },
  rideOverlay: false,
  offbeatShift: false,
  sparseBars: 1,
  groove: GROOVES[0],
  gap: { mode: 'off', playBars: 3, muteBars: 1, dropChance: 0.25, keepFirst: true },
  trainer: { enabled: false, startBpm: 80, targetBpm: 140, step: 2, every: 4, unit: 'bars', onReach: 'hold' },
};

export const DEFAULT_SETTINGS: Settings = {
  timeline: DEFAULT_TIMELINE,
  kit: 'woodblock',
  mix: DEFAULT_MIX,
  masterVolume: 0.8,
  drone: { enabled: false, note: 9, octave: 2, a4: 440, volume: 0.4 },
  gapVisualHint: true,
};

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** 保留一位小数，这样 135 ÷2 ×2 仍能回到 135。 */
export function normalizeBpm(v: number): number {
  return clamp(Math.round(v * 10) / 10, BPM_MIN, BPM_MAX);
}

// ---------- 外来数据校验（localStorage 与导入的 JSON） ----------

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const num = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d;
const int = (v: unknown, lo: number, hi: number, d: number) => Math.round(num(v, lo, hi, d));
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const str = (v: unknown, d: string, max = 60) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : d);
function oneOf<T>(v: unknown, options: readonly T[], d: T): T {
  return options.includes(v as T) ? (v as T) : d;
}

export function sanitizeGroove(raw: unknown): GroovePreset | null {
  const g = obj(raw);
  const ts = obj(g.timeSignature);
  const numerator = int(ts.numerator, 1, 16, 0);
  const stepsPerBar = int(g.stepsPerBar, 1, 32, 0);
  if (!numerator || !stepsPerBar || typeof g.id !== 'string') return null;
  const denominator = oneOf(ts.denominator, [4, 8] as const, 4);
  const bars = oneOf(g.bars, [1, 2] as const, 1);
  const tracks: GroovePreset['tracks'] = {};
  for (const id of TRACK_IDS) {
    const t = obj(g.tracks)[id];
    if (Array.isArray(t)) tracks[id] = Array.from({ length: bars * stepsPerBar }, (_, i) => num(t[i], 0, 1, 0));
  }
  const grouping = Array.isArray(g.grouping) ? g.grouping.map((n) => int(n, 1, 16, 1)) : undefined;
  const validGrouping = grouping && grouping.reduce((a, b) => a + b, 0) === stepsPerBar;
  // 步长必须能整除拍子，否则界面与时间轴的分拍会对不上
  const perBeat = stepsPerBar / (numerator * cellBeats({ numerator, denominator }));
  if (!validGrouping && perBeat > 1 && !Number.isInteger(Math.round(perBeat * 1e6) / 1e6)) return null;
  return {
    id: g.id.slice(0, 60),
    name: str(g.name, '未命名节奏型'),
    category: oneOf(g.category, ['swing', 'latin', 'odd-modern'] as const, 'swing'),
    timeSignature: { numerator, denominator },
    bars,
    stepsPerBar,
    swingTarget: oneOf(g.swingTarget, ['8th', '16th', 'none'] as const, 'none'),
    defaultSwing: num(g.defaultSwing, SWING_MIN, SWING_MAX, 50),
    defaultBpm: normalizeBpm(num(g.defaultBpm, BPM_MIN, BPM_MAX, 120)),
    description: str(g.description, '', 200),
    ...(validGrouping ? { grouping } : {}),
    tracks,
  };
}

function sanitizeTimeline(raw: unknown): TimelineSettings {
  const t = obj(raw);
  const d = DEFAULT_TIMELINE;
  const m = obj(t.meter);
  const meter = {
    numerator: int(m.numerator, 1, 16, 4),
    denominator: oneOf<Denominator>(m.denominator, [2, 4, 8, 16], 4),
  };
  const fallback = defaultBeats(meter);
  const rawBeats = Array.isArray(t.beats) ? t.beats : [];
  const beats = fallback.map((b, i) => oneOf<BeatState>(rawBeats[i], ['accent', 'normal', 'ghost', 'mute'], b));
  const l = obj(t.layers);
  const g = obj(t.gap);
  const r = obj(t.trainer);
  return {
    mode: oneOf(t.mode, ['click', 'groove'] as const, d.mode),
    bpm: normalizeBpm(num(t.bpm, BPM_MIN, BPM_MAX, d.bpm)),
    swing: num(t.swing, SWING_MIN, SWING_MAX, d.swing),
    swingGrid: oneOf(t.swingGrid, ['8th', '16th'] as const, d.swingGrid),
    meter,
    beats,
    layers: {
      quarter: num(l.quarter, 0, 1, 1),
      eighth: num(l.eighth, 0, 1, 0),
      triplet: num(l.triplet, 0, 1, 0),
      sixteenth: num(l.sixteenth, 0, 1, 0),
    },
    rideOverlay: bool(t.rideOverlay, false),
    offbeatShift: bool(t.offbeatShift, false),
    sparseBars: oneOf(t.sparseBars, [1, 2] as const, 1),
    groove: sanitizeGroove(t.groove) ?? d.groove,
    gap: {
      mode: oneOf(g.mode, ['off', 'cycle', 'random'] as const, 'off'),
      playBars: int(g.playBars, 1, 16, d.gap.playBars),
      muteBars: int(g.muteBars, 1, 8, d.gap.muteBars),
      dropChance: num(g.dropChance, 0, 0.8, d.gap.dropChance),
      keepFirst: bool(g.keepFirst, d.gap.keepFirst),
    },
    trainer: {
      enabled: bool(r.enabled, false),
      startBpm: normalizeBpm(num(r.startBpm, BPM_MIN, BPM_MAX, d.trainer.startBpm)),
      targetBpm: normalizeBpm(num(r.targetBpm, BPM_MIN, BPM_MAX, d.trainer.targetBpm)),
      step: num(r.step, 1, 50, d.trainer.step),
      every: int(r.every, 1, 600, d.trainer.every),
      unit: oneOf(r.unit, ['bars', 'seconds'] as const, d.trainer.unit),
      onReach: oneOf(r.onReach, ['hold', 'stop'] as const, d.trainer.onReach),
    },
  };
}

export function sanitizeSettings(raw: unknown): Settings {
  const s = obj(raw);
  const d = DEFAULT_SETTINGS;
  const mix = {} as Mix;
  for (const id of TRACK_IDS as readonly TrackId[]) {
    const m = obj(obj(s.mix)[id]);
    mix[id] = { volume: num(m.volume, 0, 1, DEFAULT_MIX[id].volume), muted: bool(m.muted, false) };
  }
  const dr = obj(s.drone);
  return {
    timeline: sanitizeTimeline(s.timeline),
    kit: oneOf(s.kit, KITS.map((k) => k.id), d.kit),
    mix,
    masterVolume: num(s.masterVolume, 0, 1, d.masterVolume),
    drone: {
      enabled: bool(dr.enabled, false),
      note: int(dr.note, 0, 11, d.drone.note),
      octave: oneOf(dr.octave, [2, 3, 4] as const, d.drone.octave),
      a4: int(dr.a4, 432, 445, d.drone.a4),
      volume: num(dr.volume, 0, 1, d.drone.volume),
    },
    gapVisualHint: bool(s.gapVisualHint, d.gapVisualHint),
  };
}

export function toPresetSettings({ masterVolume: _, ...rest }: Settings): PresetSettings {
  return rest;
}

export function sanitizePreset(raw: unknown): PracticePreset | null {
  const p = obj(raw);
  if (!p.settings || typeof p.settings !== 'object') return null;
  return {
    id: str(p.id, newId()),
    name: str(p.name, '未命名预设'),
    settings: toPresetSettings(sanitizeSettings(p.settings)),
  };
}

export function newId(): string {
  return `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
