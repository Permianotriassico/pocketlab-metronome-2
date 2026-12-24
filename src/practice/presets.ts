import { beatsFromGrouping } from '../engine/meter';
import type { TimelineSettings } from '../engine/types';
import { GROOVES } from '../groove/library';
import { DEFAULT_SETTINGS, DEFAULT_TIMELINE, type Settings } from '../state/settings';

export interface BuiltinPreset {
  id: string;
  name: string;
  note: string;
  kit: Settings['kit'];
  timeline: TimelineSettings;
}

const t = (p: Partial<TimelineSettings>): TimelineSettings => ({ ...DEFAULT_TIMELINE, ...p });
const groove = (id: string) => GROOVES.find((g) => g.id === id)!;

export const BUILTIN_PRESETS: readonly BuiltinPreset[] = [
  {
    id: 'b-medium-swing', name: 'Medium Swing 2&4', note: '只响 2、4 拍踩镲，1、3 拍自己站稳', kit: 'jazz',
    timeline: t({ bpm: 130, swing: 62, beats: ['mute', 'accent', 'mute', 'accent'] }),
  },
  {
    id: 'b-gap-31', name: 'Gap Click 3+1', note: '响 3 小节、静音 1 小节，检验是否跑拍', kit: 'woodblock',
    timeline: t({ bpm: 120, gap: { ...DEFAULT_TIMELINE.gap, mode: 'cycle', playBars: 3, muteBars: 1 } }),
  },
  {
    id: 'b-bebop', name: 'Up-Tempo Bebop Ride', note: '快板 Ride，练八分音符连贯度', kit: 'jazz',
    timeline: t({ mode: 'groove', bpm: 220, swing: 56, groove: groove('bebop') }),
  },
  {
    id: 'b-take-five', name: 'Odd Meter 5/4 Take Five', note: '3+2 分组的 5/4 摇摆', kit: 'jazz',
    timeline: t({
      mode: 'groove', bpm: 170, swing: 63, groove: groove('five-four'),
      meter: { numerator: 5, denominator: 4 }, beats: beatsFromGrouping([3, 2]),
    }),
  },
  {
    id: 'b-ballad', name: 'Slow Ballad Subdivisions', note: '慢板加三连音细分，填满拍间空隙', kit: 'woodblock',
    timeline: t({ bpm: 66, swing: 66.7, layers: { quarter: 1, eighth: 0, triplet: 0.45, sixteenth: 0 } }),
  },
];

export function builtinSettings(p: BuiltinPreset, current: Settings): Settings {
  return { ...DEFAULT_SETTINGS, timeline: p.timeline, kit: p.kit, masterVolume: current.masterVolume, drone: current.drone };
}
