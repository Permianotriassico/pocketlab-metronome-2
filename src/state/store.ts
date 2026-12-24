import { useSyncExternalStore } from 'react';
import { MetronomeEngine } from '../engine/MetronomeEngine';
import { beatsFromGrouping, defaultBeats, nextBeatState } from '../engine/meter';
import type { GapConfig, GroovePreset, Meter, TimelineSettings, TrackId, TrainerConfig } from '../engine/types';
import { GROOVES, nextStepValue, withStep } from '../groove/library';
import { builtinSettings, type BuiltinPreset } from '../practice/presets';
import { TapTempo } from '../practice/tapTempo';
import { matchTemplate, templatePatch, type TemplateId } from '../practice/templates';
import {
  DEFAULT_SETTINGS,
  newId,
  normalizeBpm,
  sanitizeGroove,
  sanitizePreset,
  sanitizeSettings,
  toPresetSettings,
  type PracticePreset,
  type Settings,
} from './settings';

export interface AppState {
  settings: Settings;
  presets: PracticePreset[];
  customGrooves: GroovePreset[];
  activePreset: string | null;
  bpmLock: boolean;
  visualFlash: boolean;
  playing: boolean;
  tapCount: number;
  /** 声音被系统打断，等待用户触摸恢复 */
  interrupted: boolean;
}

const STORAGE_KEY = 'plm2.state';

function load(): AppState {
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {};
  } catch {
    // 数据损坏或禁用存储时用默认值
  }
  const settings = raw.settings ? sanitizeSettings(raw.settings) : DEFAULT_SETTINGS;
  return {
    // 打开页面时不能自动发声
    settings: { ...settings, drone: { ...settings.drone, enabled: false } },
    presets: list(raw.presets, sanitizePreset),
    customGrooves: list(raw.customGrooves, sanitizeGroove),
    activePreset: typeof raw.activePreset === 'string' ? raw.activePreset : null,
    bpmLock: raw.bpmLock === true,
    visualFlash: raw.visualFlash === true,
    playing: false,
    tapCount: 0,
    interrupted: false,
  };
}

function list<T>(raw: unknown, parse: (v: unknown) => T | null): T[] {
  return Array.isArray(raw) ? raw.map(parse).filter((x): x is T => x !== null) : [];
}

let state = load();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function save(): void {
  clearTimeout(saveTimer);
  const { playing: _p, tapCount: _t, interrupted: _i, ...rest } = state;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rest));
  } catch {
    // 隐私模式或空间不足：本次会话仍可使用
  }
}

function set(patch: Partial<AppState>, restartTrainer = false): void {
  const prev = state;
  state = { ...state, ...patch };
  if (state.settings !== prev.settings) engine.update(state.settings, restartTrainer);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 400);
  listeners.forEach((l) => l());
}

export const engine = new MetronomeEngine(state.settings, {
  onPlayingChange: (playing) => set({ playing }),
  onBpm: (bpm) => timeline({ bpm }),
  onInterrupted: (interrupted) => set({ interrupted }),
});

window.addEventListener('pagehide', save);

export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => selector(state),
  );
}

export const getState = () => state;

function settings(patch: Partial<Settings>): void {
  set({ settings: { ...state.settings, ...patch } });
}

function timeline(patch: Partial<TimelineSettings>): void {
  settings({ timeline: { ...state.settings.timeline, ...patch } });
}

const tapper = new TapTempo();
let tapTimer: ReturnType<typeof setTimeout> | undefined;
let lastSwing = 62;
let grooveBeforeTwoFour: GroovePreset | null = null;

export const actions = {
  settings,
  timeline,
  toggleLock: () => set({ bpmLock: !state.bpmLock }),
  toggleFlash: () => set({ visualFlash: !state.visualFlash }),

  togglePlay(): void {
    if (engine.playing) engine.stop();
    else engine.start();
  },

  // ---------- 速度 ----------
  setBpm: (bpm: number) => timeline({ bpm: normalizeBpm(bpm) }),
  nudgeBpm: (delta: number) => timeline({ bpm: normalizeBpm(state.settings.timeline.bpm + delta) }),
  scaleBpm: (factor: number) => timeline({ bpm: normalizeBpm(state.settings.timeline.bpm * factor) }),
  tap(ms: number): void {
    const { count, bpm } = tapper.tap(ms);
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => {
      tapper.reset();
      set({ tapCount: 0 });
    }, 2500);
    if (bpm !== null) timeline({ bpm: normalizeBpm(Math.round(bpm)) });
    set({ tapCount: count });
  },

  // ---------- Swing ----------
  setSwing(swing: number): void {
    if (swing > 50) lastSwing = swing;
    timeline({ swing });
  },
  toggleSwing(): void {
    const { swing } = state.settings.timeline;
    if (swing > 50) lastSwing = swing;
    timeline({ swing: swing > 50 ? 50 : lastSwing });
  },

  // ---------- 网格 ----------
  setMeter(meter: Meter): void {
    timeline({ meter, beats: defaultBeats(meter), sparseBars: 1 });
  },
  setGrouping: (grouping: number[]) => timeline({ beats: beatsFromGrouping(grouping) }),
  cycleBeat(i: number): void {
    const beats = [...state.settings.timeline.beats];
    beats[i] = nextBeatState(beats[i]);
    timeline({ beats });
  },
  applyTemplate(id: TemplateId): void {
    const t = state.settings.timeline;
    const patch = { timeline: { ...t, ...templatePatch(id, t), mode: 'click' as const } };
    settings(id === 'two-four' ? { ...patch, kit: 'jazz' } : patch);
  },
  toggleRideOverlay(): void {
    const on = !state.settings.timeline.rideOverlay;
    timeline({ rideOverlay: on, ...(on ? { offbeatShift: false } : {}) });
  },
  /** 首屏 2&4 开关：只剩 2、4 拍踩镲。临时切换，保留当前速度与 Swing */
  toggleTwoFour(): void {
    const t = state.settings.timeline;
    if (t.mode === 'click') {
      actions.applyTemplate(matchTemplate(t) === 'two-four' ? 'standard' : 'two-four');
    } else if (t.groove.id === 'two-four-hat') {
      timeline({ groove: grooveBeforeTwoFour ?? GROOVES[0] });
    } else {
      grooveBeforeTwoFour = t.groove;
      timeline({ groove: GROOVES.find((g) => g.id === 'two-four-hat')! });
    }
  },

  // ---------- 节奏型 ----------
  /** 从直拍的节拍模式切过来时，带入节奏型自己的 Swing，否则摇摆节奏型会变成直拍。速度不变。 */
  setMode(mode: TimelineSettings['mode']): void {
    const t = state.settings.timeline;
    const g = t.groove;
    const adopt = mode === 'groove' && t.mode !== 'groove' && t.swing === 50 && g.defaultSwing > 50 && g.swingTarget !== 'none';
    timeline({ mode, ...(adopt ? { swing: g.defaultSwing, swingGrid: g.swingTarget as '8th' | '16th' } : {}) });
  },
  selectGroove(g: GroovePreset): void {
    if (g.defaultSwing > 50) lastSwing = g.defaultSwing;
    timeline({
      mode: 'groove',
      groove: g,
      swing: g.defaultSwing,
      ...(g.swingTarget === 'none' ? {} : { swingGrid: g.swingTarget }),
      ...(state.bpmLock ? {} : { bpm: g.defaultBpm }),
    });
  },
  stepGroove(dir: 1 | -1): void {
    const all = [...GROOVES, ...state.customGrooves];
    const i = all.findIndex((g) => g.id === state.settings.timeline.groove.id);
    actions.selectGroove(all[(i + dir + all.length) % all.length]);
  },
  cycleStep(id: TrackId, step: number): void {
    const g = state.settings.timeline.groove;
    timeline({ groove: withStep(g, id, step, nextStepValue(g.tracks[id]?.[step] ?? 0)) });
  },
  revertGroove(): void {
    const source = findGroove(state.settings.timeline.groove.id);
    if (source) timeline({ groove: source });
  },
  saveGroove(name: string): void {
    const t = state.settings.timeline;
    const g: GroovePreset = {
      ...t.groove, id: newId(), name, defaultBpm: t.bpm, defaultSwing: t.swing, description: `改自 ${t.groove.name}`,
      ...(t.groove.swingTarget === '16th' || t.groove.swingTarget === '8th' ? { swingTarget: t.swingGrid } : {}),
    };
    set({ customGrooves: [...state.customGrooves, g] });
    timeline({ groove: g });
  },
  deleteGroove(id: string): void {
    set({ customGrooves: state.customGrooves.filter((g) => g.id !== id) });
  },
  toggleTrack(id: TrackId): void {
    const { mix } = state.settings;
    settings({ mix: { ...mix, [id]: { ...mix[id], muted: !mix[id].muted } } });
  },
  setTrackVolume(id: TrackId, volume: number): void {
    const { mix } = state.settings;
    settings({ mix: { ...mix, [id]: { volume, muted: false } } });
  },

  // ---------- 练习 ----------
  setGap: (p: Partial<GapConfig>) => timeline({ gap: { ...state.settings.timeline.gap, ...p } }),
  toggleGap(): void {
    actions.setGap({ mode: state.settings.timeline.gap.mode === 'off' ? 'cycle' : 'off' });
  },
  setTrainer: (p: Partial<TrainerConfig>) => timeline({ trainer: { ...state.settings.timeline.trainer, ...p } }),

  // ---------- 预设 ----------
  loadBuiltin(p: BuiltinPreset): void {
    set({ settings: builtinSettings(p, state.settings), activePreset: p.id }, true);
  },
  loadPreset(p: PracticePreset): void {
    set({ settings: { ...p.settings, masterVolume: state.settings.masterVolume }, activePreset: p.id }, true);
  },
  savePreset(name: string): void {
    const p: PracticePreset = { id: newId(), name, settings: toPresetSettings(state.settings) };
    set({ presets: [...state.presets, p], activePreset: p.id });
  },
  overwritePreset(id: string): void {
    set({ presets: state.presets.map((p) => (p.id === id ? { ...p, settings: toPresetSettings(state.settings) } : p)) });
  },
  renamePreset(id: string, name: string): void {
    set({ presets: state.presets.map((p) => (p.id === id ? { ...p, name } : p)) });
  },
  deletePreset(id: string): void {
    set({ presets: state.presets.filter((p) => p.id !== id) });
  },
  movePresetUp(id: string): void {
    const presets = [...state.presets];
    const i = presets.findIndex((p) => p.id === id);
    if (i > 0) [presets[i - 1], presets[i]] = [presets[i], presets[i - 1]];
    set({ presets });
  },
  exportJson(): string {
    return JSON.stringify(
      { app: 'pocketlab-metronome', version: 1, presets: state.presets, customGrooves: state.customGrooves },
      null, 2,
    );
  },
  /** 返回导入条数；内容不可识别时抛错。重复导入同一文件会更新而不是堆叠。 */
  importJson(text: string): { presets: number; grooves: number } {
    const raw = JSON.parse(text) as { app?: string; presets?: unknown; customGrooves?: unknown };
    if (raw?.app !== 'pocketlab-metronome') throw new Error('不是 PocketLab 的导出文件');
    const presets = list(raw.presets, sanitizePreset);
    const grooves = list(raw.customGrooves, sanitizeGroove).filter((g) => !GROOVES.some((b) => b.id === g.id));
    set({ presets: merge(state.presets, presets), customGrooves: merge(state.customGrooves, grooves) });
    return { presets: presets.length, grooves: grooves.length };
  },
};

function merge<T extends { id: string }>(old: T[], incoming: T[]): T[] {
  const map = new Map(old.map((x) => [x.id, x]));
  incoming.forEach((x) => map.set(x.id, x));
  return [...map.values()];
}

export function findGroove(id: string): GroovePreset | undefined {
  return GROOVES.find((g) => g.id === id) ?? state.customGrooves.find((g) => g.id === id);
}
