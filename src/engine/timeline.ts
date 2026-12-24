import { gapStatus, shouldDropBeat } from '../practice/gap';
import { trainerRebase, trainerStart, trainerTick, type TrainerState } from '../practice/speedTrainer';
import { cellBeats, grooveCells, grooveStepBeats, isCompound } from './meter';
import { grooveSwingGrid, swingLevel, swingPhase } from './swing';
import {
  TRACK_IDS,
  type BeatState,
  type GapConfig,
  type GapStatus,
  type Hit,
  type ScheduledEvent,
  type TimelineSettings,
} from './types';

/** 落后超过此值即整体重同步（切后台再回来） */
export const RESYNC_THRESHOLD = 0.5;
/** 落后超过此值的事件只推进、不发声 */
const LATE_TOLERANCE = 0.03;
const RESYNC_LEAD = 0.05;

const STATE_LEVEL: Record<BeatState, number> = { accent: 1, normal: 0.75, ghost: 0.35, mute: 0 };

interface Slot {
  id: string;
  phase: number;
  subIndex: number;
  step: number;
  state: BeatState;
  hits: Hit[];
}

export interface AdvanceResult {
  events: ScheduledEvent[];
  /** 变速训练器给出的新速度 */
  bpm: number | null;
  /** 训练完成、应当停止的时刻 */
  stopAt: number | null;
}

/** 结构相同才能立即生效；结构变化要等到下一小节。 */
export function structureKey(s: TimelineSettings): string {
  if (s.mode === 'click') return `click:${s.meter.numerator}/${s.meter.denominator}`;
  const g = s.groove;
  return `groove:${g.id}:${g.timeSignature.numerator}/${g.timeSignature.denominator}:${g.bars}x${g.stepsPerBar}`;
}

const gapKey = (g: GapConfig) => `${g.mode}:${g.playBars}:${g.muteBars}`;

/**
 * 纯逻辑时间轴：不接触 AudioContext，只根据传入的时钟产出事件。
 *
 * 游标记录"格内相位 + 该相位的绝对时间"。下一事件的时间总是由游标推算，
 * 所以速度、Swing、网格都能随时修改，既不跳拍也不累积误差。
 */
export class Timeline {
  private active: TimelineSettings;
  private pending: TimelineSettings | null = null;
  private random: () => number;

  private cursorTime = 0;
  private cursorPhase = 0;
  private done = new Set<string>();

  private barIndex = 0;
  private patternBar = 0;
  private cellIndex = 0;
  private dropped = false;

  private gapOrigin = 0;
  private gapKey = '';
  private gap: GapStatus | null = null;

  private trainer: TrainerState | null = null;
  private trainerBar = 0;
  private trainerTime = 0;

  private emittedBpm: number | null = null;
  private stopAt: number | null = null;
  running = false;

  constructor(settings: TimelineSettings, random: () => number = Math.random) {
    this.active = settings;
    this.random = random;
  }

  start(time: number): void {
    if (this.pending) this.active = this.pending;
    this.pending = null;
    this.running = true;
    this.cursorTime = time;
    this.barIndex = 0;
    this.patternBar = 0;
    this.gapOrigin = 0;
    this.gapKey = gapKey(this.active.gap);
    this.trainer = null;
    this.stopAt = null;
    this.emittedBpm = null;
    this.enterBar();
  }

  stop(): void {
    this.running = false;
    if (this.pending) this.active = this.pending;
    this.pending = null;
  }

  /**
   * now 用于在改速度时保持当前相位。
   * restartTrainer：载入预设时让变速训练从新的起始速度重新开始。
   */
  update(next: TimelineSettings, now: number, restartTrainer = false): void {
    if (!this.running) {
      this.active = next;
      this.pending = null;
      return;
    }
    const { unit, every } = this.active.trainer;
    if (structureKey(next) === structureKey(this.active)) {
      this.pending = null;
      this.changeTempo(next.bpm, now);
      this.active = next;
    } else {
      // 旧节奏型播完本小节；混音、Gap、训练器等非结构参数先行生效
      this.pending = next;
      const { mode, meter, beats, groove, bpm, swing, swingGrid, sparseBars, rideOverlay, offbeatShift, layers } = this.active;
      this.active = { ...next, mode, meter, beats, groove, bpm, swing, swingGrid, sparseBars, rideOverlay, offbeatShift, layers };
    }
    if (restartTrainer) {
      this.trainer = null;
    } else if (this.trainer && (unit !== next.trainer.unit || every !== next.trainer.every)) {
      // 旧进度在新周期或新单位下没有意义：保持当前速度，重新计一个周期
      this.trainer = trainerRebase(this.trainer.bpm, this.trainerProgress());
    }
  }

  /** 产出 horizon 之前的全部事件，并推进游标。 */
  advance(now: number, horizon: number): AdvanceResult {
    const events: ScheduledEvent[] = [];
    while (this.running && this.stopAt === null) {
      const beat = 60 / this.active.bpm;
      const dur = this.cellBeats() * beat;
      const slot = this.nextSlot();
      const phase = slot ? slot.phase : 1;
      const time = this.cursorTime + (phase - this.cursorPhase) * dur;
      if (time >= horizon) break;
      if (now - time > RESYNC_THRESHOLD) {
        const shift = now + RESYNC_LEAD - time;
        this.cursorTime += shift;
        // 卡住的时间没有在练，不计入按秒变速的进度
        this.trainerTime += shift;
        continue;
      }
      this.cursorTime = time;
      this.cursorPhase = phase;
      if (!slot) {
        this.nextCell();
        continue;
      }
      this.done.add(slot.id);
      events.push(this.toEvent(slot, time, now - time > LATE_TOLERANCE));
    }
    const bpm = this.emittedBpm;
    this.emittedBpm = null;
    return { events, bpm, stopAt: this.stopAt };
  }

  private changeTempo(bpm: number, now: number): void {
    const old = this.active.bpm;
    if (bpm === old) return;
    if (now > this.cursorTime) {
      const dur = (this.cellBeats() * 60) / old;
      this.cursorPhase = Math.min(1, this.cursorPhase + (now - this.cursorTime) / dur);
      this.cursorTime = now;
    }
    if (this.trainer) this.trainer = trainerRebase(bpm, this.trainerProgress());
  }

  private cellCount(): number {
    const s = this.active;
    return s.mode === 'click' ? s.meter.numerator : grooveCells(s.groove).length;
  }

  private cellBeats(): number {
    const s = this.active;
    if (s.mode === 'click') return cellBeats(s.meter);
    return (grooveCells(s.groove)[this.cellIndex] ?? 1) * grooveStepBeats(s.groove);
  }

  private nextCell(): void {
    this.cursorPhase = 0;
    this.cellIndex++;
    if (this.cellIndex < this.cellCount()) {
      this.enterCell();
      return;
    }
    this.barIndex++;
    this.trainerBar++;
    this.patternBar = this.active.mode === 'groove' ? (this.patternBar + 1) % this.active.groove.bars : 0;
    if (this.pending) {
      const bpmChanged = this.pending.bpm !== this.active.bpm;
      this.active = this.pending;
      this.pending = null;
      this.patternBar = 0;
      if (this.trainer && bpmChanged) {
        this.trainer = trainerRebase(this.active.bpm, this.trainerProgress());
      }
    }
    this.enterBar();
  }

  private enterBar(): void {
    this.cellIndex = 0;
    this.cursorPhase = 0;
    const key = gapKey(this.active.gap);
    if (key !== this.gapKey) {
      this.gapKey = key;
      this.gapOrigin = this.barIndex;
    }
    this.gap = gapStatus(this.active.gap, this.barIndex - this.gapOrigin);
    this.enterCell();
  }

  private enterCell(): void {
    this.done.clear();
    this.runTrainer();
    this.dropped = shouldDropBeat(this.active.gap, this.cellIndex, this.random);
  }

  private trainerProgress(): number {
    return this.active.trainer.unit === 'bars' ? this.trainerBar : this.cursorTime - this.trainerTime;
  }

  private runTrainer(): void {
    const cfg = this.active.trainer;
    if (!cfg.enabled) {
      this.trainer = null;
      return;
    }
    if (!this.trainer) {
      if (this.cellIndex !== 0) return;
      this.trainerBar = 0;
      this.trainerTime = this.cursorTime;
      this.trainer = trainerStart(cfg, 0);
    } else if (cfg.unit === 'seconds' || this.cellIndex === 0) {
      this.trainer = trainerTick(cfg, this.trainer, this.trainerProgress());
    }
    if (this.trainer.finished && cfg.onReach === 'stop') {
      this.stopAt = this.cursorTime;
      return;
    }
    if (this.trainer.bpm !== this.active.bpm) {
      this.active = { ...this.active, bpm: this.trainer.bpm };
      this.emittedBpm = this.trainer.bpm;
    }
  }

  private nextSlot(): Slot | null {
    const slots = this.active.mode === 'click' ? this.clickSlots() : this.grooveSlots();
    let best: Slot | null = null;
    for (const s of slots) {
      // 游标之前的位置已经过去：播放中新打开的细分层从下一个位置开始响，不补响
      if (this.done.has(s.id) || s.phase < this.cursorPhase) continue;
      if (!best || s.phase < best.phase) best = s;
    }
    return best;
  }

  private clickSlots(): Slot[] {
    const s = this.active;
    const i = this.cellIndex;
    const silentBar = this.barIndex % s.sparseBars !== 0;
    const state = silentBar ? 'mute' : (s.beats[i] ?? 'normal');
    const level = STATE_LEVEL[state];
    const compound = isCompound(s.meter);
    const backbeat = compound ? i % 6 === 3 : i % 2 === 1;
    const swung = (p: number) => swingPhase(p, s.swing, swingLevel(s.meter.denominator, s.swingGrid));
    const kit = (role: Extract<Hit, { kind: 'kit' }>['role'], lv: number): Hit[] =>
      lv > 0 ? [{ kind: 'kit', role, level: lv, backbeat }] : [];
    const main = kit(state === 'accent' ? 'accent' : 'normal', level * s.layers.quarter);

    const beat: Slot = { id: 'beat', phase: 0, subIndex: 0, step: -1, state, hits: main };
    if (s.offbeatShift) {
      return [
        { ...beat, hits: [] },
        { id: 'half', phase: swung(0.5), subIndex: 2, step: -1, state, hits: main },
      ];
    }

    const sub = level > 0 ? 0.5 + 0.5 * level : 0;
    const { eighth, triplet, sixteenth } = s.layers;
    const half = kit(eighth >= sixteenth ? 'offbeat' : 'sub', sub * Math.max(eighth, sixteenth));
    if (s.rideOverlay && !silentBar) {
      const [on, off] = compound
        ? [[0.9, 0, 0.45][i % 3], 0]
        : [backbeat ? 1 : 0.8, backbeat ? 0.45 : 0];
      if (on) beat.hits = [...main, { kind: 'track', track: 'ride', level: on }];
      if (off) half.push({ kind: 'track', track: 'ride', level: off });
    }

    const slots = [beat];
    const add = (id: string, phase: number, subIndex: number, hits: Hit[]) => {
      if (hits.length) slots.push({ id, phase, subIndex, step: -1, state, hits });
    };
    add('q1', swung(0.25), 1, kit('sub', sub * sixteenth));
    add('half', swung(0.5), 2, half);
    add('q3', swung(0.75), 3, kit('sub', sub * sixteenth));
    add('t1', 1 / 3, 1, kit('sub', sub * triplet));
    add('t2', 2 / 3, 2, kit('sub', sub * triplet));
    return slots;
  }

  private grooveSlots(): Slot[] {
    const { groove: g, swing, swingGrid } = this.active;
    const cells = grooveCells(g);
    const count = cells[this.cellIndex];
    let first = this.patternBar * g.stepsPerBar;
    for (let c = 0; c < this.cellIndex; c++) first += cells[c];
    const grid = grooveSwingGrid(g, swingGrid, count);
    const slots: Slot[] = [];
    for (let k = 0; k < count; k++) {
      const step = first + k;
      const hits: Hit[] = [];
      let peak = 0;
      for (const id of TRACK_IDS) {
        const level = g.tracks[id]?.[step] ?? 0;
        if (level > 0) hits.push({ kind: 'track', track: id, level });
        peak = Math.max(peak, level);
      }
      const phase = grid ? swingPhase(k / count, swing, grid === '8th' ? 1 : 2) : k / count;
      const state: BeatState = peak >= 0.9 ? 'accent' : peak > 0.5 ? 'normal' : peak > 0 ? 'ghost' : 'mute';
      slots.push({ id: `s${k}`, phase, subIndex: k, step, state, hits });
    }
    return slots;
  }

  private toEvent(slot: Slot, time: number, late: boolean): ScheduledEvent {
    const isMutedBar = this.active.gap.mode === 'cycle' && this.gap?.phase === 'gap';
    const isDropped = this.active.gap.mode === 'random' && this.dropped;
    return {
      time,
      barIndex: this.barIndex,
      patternBar: this.patternBar,
      beatIndex: this.cellIndex,
      beatsInBar: this.cellCount(),
      subIndex: slot.subIndex,
      step: slot.step,
      state: slot.state,
      isMutedBar,
      isDropped,
      hits: isMutedBar || isDropped ? [] : slot.hits,
      gap: this.active.gap.mode === 'cycle' ? this.gap : null,
      key: structureKey(this.active),
      late,
    };
  }
}
