import { defaultBeats } from '../engine/meter';
import type { BeatState, TimelineSettings } from '../engine/types';

export type TemplateId = 'standard' | 'two-four' | 'first-only' | 'every-two' | 'offbeat';

export const TEMPLATES: { id: TemplateId; label: string }[] = [
  { id: 'standard', label: '标准 4/4' },
  { id: 'two-four', label: '2 & 4 踩镲' },
  { id: 'first-only', label: '只听第 1 拍' },
  { id: 'every-two', label: '每 2 小节 1 拍' },
  { id: 'offbeat', label: '反拍 “&”' },
];

const firstOnly = (n: number): BeatState[] => Array.from({ length: n }, (_, i) => (i === 0 ? 'accent' : 'mute'));
const TWO_FOUR: BeatState[] = ['mute', 'accent', 'mute', 'accent'];

type Patch = Partial<TimelineSettings>;

export function templatePatch(id: TemplateId, t: TimelineSettings): Patch {
  const base: Patch = { rideOverlay: false, offbeatShift: false, sparseBars: 1 };
  const four = { meter: { numerator: 4, denominator: 4 as const } };
  // 极简模板只留一声，细分层一并关掉
  const single = { layers: { quarter: t.layers.quarter || 1, eighth: 0, triplet: 0, sixteenth: 0 } };
  switch (id) {
    case 'standard':
      return { ...base, ...four, beats: defaultBeats(four.meter) };
    case 'two-four':
      return { ...base, ...four, beats: TWO_FOUR, rideOverlay: t.rideOverlay };
    case 'first-only':
      return { ...base, ...single, beats: firstOnly(t.meter.numerator) };
    case 'every-two':
      return { ...base, ...single, beats: firstOnly(t.meter.numerator), sparseBars: 2 };
    case 'offbeat':
      return { ...base, offbeatShift: true, beats: t.beats.every((b) => b === 'mute') ? defaultBeats(t.meter) : t.beats };
  }
}

const same = (a: BeatState[], b: BeatState[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export function matchTemplate(t: TimelineSettings): TemplateId | null {
  if (t.offbeatShift) return 'offbeat';
  const isFour = t.meter.numerator === 4 && t.meter.denominator === 4;
  if (t.sparseBars === 2) return same(t.beats, firstOnly(t.meter.numerator)) ? 'every-two' : null;
  if (isFour && same(t.beats, TWO_FOUR)) return 'two-four';
  if (isFour && same(t.beats, defaultBeats(t.meter))) return 'standard';
  if (t.meter.numerator > 1 && same(t.beats, firstOnly(t.meter.numerator))) return 'first-only';
  return null;
}
