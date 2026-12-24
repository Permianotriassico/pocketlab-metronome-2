import type { GroovePreset, TrackId } from '../engine/types';

type Steps = Record<number, number>;

/** 由 { 步号: 力度 } 生成定长轨道。 */
export function track(length: number, steps: Steps): number[] {
  const out = new Array<number>(length).fill(0);
  for (const [i, v] of Object.entries(steps)) out[Number(i)] = v;
  return out;
}

type Def = Omit<GroovePreset, 'tracks'> & { steps: Partial<Record<TrackId, Steps>> };

function define({ steps, ...rest }: Def): GroovePreset {
  const len = rest.bars * rest.stepsPerBar;
  const tracks: GroovePreset['tracks'] = {};
  for (const id of Object.keys(steps) as TrackId[]) tracks[id] = track(len, steps[id]!);
  return { ...rest, tracks };
}

const FOUR = { numerator: 4, denominator: 4 } as const;
const evenSteps = (len: number, v: number): Steps =>
  Object.fromEntries(Array.from({ length: len / 2 }, (_, i) => [i * 2, v]));

export const GROOVES: readonly GroovePreset[] = [
  define({
    id: 'classic-swing', name: 'Classic Swing Ride', category: 'swing',
    timeSignature: FOUR, bars: 1, stepsPerBar: 8, swingTarget: '8th', defaultSwing: 63, defaultBpm: 135,
    description: 'Spang-a-lang 叮叮镲，2、4 拍踩镲。练 Walking Bass 和即兴的基本盘。',
    steps: {
      ride: { 0: 0.8, 2: 1.0, 3: 0.45, 4: 0.75, 6: 1.0, 7: 0.45 },
      hihat: { 2: 0.9, 6: 0.9 },
    },
  }),
  define({
    id: 'two-four-hat', name: '2 & 4 Hi-Hat Only', category: 'swing',
    timeSignature: FOUR, bars: 1, stepsPerBar: 8, swingTarget: '8th', defaultSwing: 62, defaultBpm: 130,
    description: '只有 2、4 拍踩镲，1、3 拍要靠自己站稳。',
    steps: { hihat: { 2: 1.0, 6: 1.0 } },
  }),
  define({
    id: 'bebop', name: 'Up-Tempo Bebop', category: 'swing',
    timeSignature: FOUR, bars: 1, stepsPerBar: 8, swingTarget: '8th', defaultSwing: 56, defaultBpm: 230,
    description: '快板。速度越高摇摆越平，跳音更轻更紧。',
    steps: {
      ride: { 0: 0.75, 2: 0.95, 3: 0.35, 4: 0.7, 6: 0.95, 7: 0.35 },
      hihat: { 2: 0.95, 6: 0.95 },
    },
  }),
  define({
    id: 'jazz-waltz', name: 'Jazz Waltz', category: 'swing',
    timeSignature: { numerator: 3, denominator: 4 }, bars: 1, stepsPerBar: 6, swingTarget: '8th', defaultSwing: 64, defaultBpm: 155,
    description: '3/4 摇摆，踩镲落在第 2 拍，注意别把它听成第 1 拍。',
    steps: { ride: { 0: 0.9, 2: 1.0, 3: 0.45, 4: 0.75 }, hihat: { 2: 0.95 } },
  }),
  define({
    id: 'ballad-brushes', name: 'Ballad Brushes', category: 'swing',
    timeSignature: FOUR, bars: 1, stepsPerBar: 8, swingTarget: '8th', defaultSwing: 66.7, defaultBpm: 62,
    description: '慢板鼓刷。拍子间隔很长，练习不抢拍和长音控制。',
    steps: {
      shaker: { 0: 0.65, 2: 0.85, 3: 0.35, 4: 0.65, 6: 0.85, 7: 0.35 },
      hihat: { 2: 0.7, 6: 0.7 },
    },
  }),
  define({
    id: 'charleston', name: 'Charleston Comp', category: 'swing',
    timeSignature: FOUR, bars: 1, stepsPerBar: 8, swingTarget: '8th', defaultSwing: 62, defaultBpm: 130,
    description: '第 1 拍加摇摆的 2&，伴奏切分的起点。跟着它练和弦 comping。',
    steps: {
      rimshot: { 0: 0.95, 3: 0.85 },
      hihat: { 2: 0.85, 6: 0.85 },
      ride: { 0: 0.6, 2: 0.75, 4: 0.6, 6: 0.75 },
    },
  }),
  define({
    id: 'gypsy-pompe', name: 'Gypsy Jazz "La Pompe"', category: 'swing',
    timeSignature: FOUR, bars: 1, stepsPerBar: 8, swingTarget: '8th', defaultSwing: 57, defaultBpm: 185,
    description: '1、3 拍闷音下扫，2、4 拍脆亮切音，模拟吉普赛节奏吉他。',
    steps: {
      kick: { 0: 0.75, 4: 0.75 },
      hihat: { 2: 0.95, 6: 0.95 },
      rimshot: { 2: 0.5, 6: 0.5 },
      shaker: { 3: 0.25, 7: 0.25 },
    },
  }),
  define({
    id: 'offbeat-trainer', name: 'Offbeat "&" Trainer', category: 'swing',
    timeSignature: FOUR, bars: 1, stepsPerBar: 8, swingTarget: '8th', defaultSwing: 62, defaultBpm: 120,
    description: '只响反拍。把听到的每一声当作 "&"，正拍自己在心里数。',
    steps: { rimshot: { 1: 0.9, 3: 0.95, 5: 0.9, 7: 0.95 } },
  }),
  define({
    id: 'bossa-32', name: 'Bossa Nova 3-2', category: 'latin',
    timeSignature: FOUR, bars: 2, stepsPerBar: 8, swingTarget: '8th', defaultSwing: 50, defaultBpm: 128,
    description: 'Bossa Clave：1, 2&, 4 | 2, 3&。直拍，八分音符要均匀。',
    steps: {
      rimshot: { 0: 0.95, 3: 0.85, 6: 0.9, 10: 0.9, 13: 0.85 },
      shaker: Object.fromEntries(Array.from({ length: 16 }, (_, i) => [i, i % 2 ? 0.3 : 0.55])),
      kick: { 0: 0.75, 3: 0.45, 4: 0.8, 7: 0.45, 8: 0.75, 11: 0.45, 12: 0.8, 15: 0.45 },
    },
  }),
  define({
    id: 'son-32', name: 'Son Clave 3-2', category: 'latin',
    timeSignature: FOUR, bars: 2, stepsPerBar: 8, swingTarget: '8th', defaultSwing: 50, defaultBpm: 150,
    description: '古巴 3-2 克拉维：1, 2&, 4 | 2, 3。先听清哪一小节是"三"。',
    steps: { rimshot: { 0: 1.0, 3: 0.9, 6: 0.95, 10: 0.95, 12: 0.95 }, shaker: evenSteps(16, 0.45) },
  }),
  define({
    id: 'son-23', name: 'Son Clave 2-3', category: 'latin',
    timeSignature: FOUR, bars: 2, stepsPerBar: 8, swingTarget: '8th', defaultSwing: 50, defaultBpm: 150,
    description: '古巴 2-3 克拉维：2, 3 | 1, 2&, 4。与 3-2 对调两小节。',
    steps: { rimshot: { 2: 0.95, 4: 0.95, 8: 1.0, 11: 0.9, 14: 0.95 }, shaker: evenSteps(16, 0.45) },
  }),
  define({
    id: 'jazz-samba', name: 'Jazz Samba', category: 'latin',
    timeSignature: FOUR, bars: 2, stepsPerBar: 8, swingTarget: '8th', defaultSwing: 50, defaultBpm: 190,
    description: 'Ride 连续八分加 Partido Alto 切分，苏尔多鼓在下面推动。',
    steps: {
      ride: {
        0: 0.8, 1: 0.4, 2: 0.9, 3: 0.5, 4: 0.8, 5: 0.4, 6: 0.9, 7: 0.5,
        8: 0.8, 9: 0.4, 10: 0.9, 11: 0.5, 12: 0.8, 13: 0.4, 14: 0.9, 15: 0.5,
      },
      rimshot: { 0: 0.9, 3: 0.85, 6: 0.85, 9: 0.8, 12: 0.9, 14: 0.8 },
      kick: { 0: 0.75, 3: 0.5, 4: 0.8, 7: 0.5, 8: 0.75, 11: 0.5, 12: 0.8, 15: 0.5 },
    },
  }),
  define({
    id: 'afro-68', name: 'Afro-Cuban 6/8', category: 'latin',
    timeSignature: { numerator: 12, denominator: 8 }, bars: 1, stepsPerBar: 12, swingTarget: 'none', defaultSwing: 50, defaultBpm: 115,
    description: 'Bembé 响铃，6/8 Feel。脚踩附点四分，手上跟铃的五长两短。',
    steps: {
      rimshot: { 0: 1.0, 2: 0.85, 4: 0.85, 5: 0.95, 7: 0.85, 9: 0.95, 11: 0.85 },
      hihat: { 0: 0.8, 3: 0.8, 6: 0.8, 9: 0.8 },
    },
  }),
  define({
    id: 'five-four', name: '5/4 "Take Five" Swing', category: 'odd-modern',
    timeSignature: { numerator: 5, denominator: 4 }, bars: 1, stepsPerBar: 10, swingTarget: '8th', defaultSwing: 63, defaultBpm: 165,
    description: '5/4，按 3+2 分组。底鼓标出两组的起点。',
    steps: {
      ride: { 0: 0.85, 2: 1.0, 3: 0.45, 4: 0.75, 6: 0.95, 8: 0.85, 9: 0.45 },
      hihat: { 2: 0.9, 6: 0.9 },
      kick: { 0: 0.7, 6: 0.65 },
    },
  }),
  define({
    id: 'seven-223', name: '7/8 Modern Jazz (2+2+3)', category: 'odd-modern',
    timeSignature: { numerator: 7, denominator: 8 }, bars: 1, stepsPerBar: 7, swingTarget: 'none', defaultSwing: 50, defaultBpm: 140,
    grouping: [2, 2, 3],
    description: '7/8，短短长。BPM 按四分音符计，每步半拍。',
    steps: {
      ride: { 0: 1.0, 1: 0.4, 2: 0.9, 3: 0.4, 4: 0.95, 5: 0.4, 6: 0.45 },
      hihat: { 2: 0.85, 4: 0.85 },
    },
  }),
  define({
    id: 'seven-322', name: '7/8 Modern Jazz (3+2+2)', category: 'odd-modern',
    timeSignature: { numerator: 7, denominator: 8 }, bars: 1, stepsPerBar: 7, swingTarget: 'none', defaultSwing: 50, defaultBpm: 140,
    grouping: [3, 2, 2],
    description: '7/8，长短短。和 2+2+3 换着练，感受重心移动。',
    steps: {
      ride: { 0: 1.0, 1: 0.4, 2: 0.45, 3: 0.95, 4: 0.4, 5: 0.9, 6: 0.4 },
      hihat: { 3: 0.85, 5: 0.85 },
    },
  }),
  define({
    id: 'neo-soul', name: 'Neo-Soul / Swung 16ths', category: 'odd-modern',
    timeSignature: FOUR, bars: 1, stepsPerBar: 16, swingTarget: '16th', defaultSwing: 59, defaultBpm: 92,
    description: '十六分摇摆。八分是平的，松弛感全在十六分的后半。',
    steps: {
      hihat: { 0: 0.75, 2: 0.5, 3: 0.3, 4: 0.75, 6: 0.5, 8: 0.75, 10: 0.5, 11: 0.3, 12: 0.75, 14: 0.5 },
      rimshot: { 4: 1.0, 12: 1.0 },
      kick: { 0: 0.9, 7: 0.7, 10: 0.85 },
    },
  }),
];

export const GROOVE_CATEGORIES: { id: GroovePreset['category']; label: string }[] = [
  { id: 'swing', label: '摇摆 Swing' },
  { id: 'latin', label: '拉丁 Latin' },
  { id: 'odd-modern', label: '奇数与现代 Odd & Modern' },
];

export function meterLabel(g: GroovePreset): string {
  return g.id === 'afro-68' ? '6/8 Feel' : `${g.timeSignature.numerator}/${g.timeSignature.denominator}`;
}

export type StepLevel = 'off' | 'ghost' | 'normal' | 'accent';
export function stepLevel(v: number): StepLevel {
  if (v <= 0) return 'off';
  if (v <= 0.5) return 'ghost';
  return v < 0.9 ? 'normal' : 'accent';
}

/** 点击步进格：静音 → 常规 → 重音 → 轻奏 → 静音 */
export function nextStepValue(v: number): number {
  return { off: 0.75, normal: 1, accent: 0.4, ghost: 0 }[stepLevel(v)];
}

export function withStep(g: GroovePreset, id: TrackId, step: number, value: number): GroovePreset {
  const len = g.bars * g.stepsPerBar;
  const next = [...(g.tracks[id] ?? new Array<number>(len).fill(0))];
  next[step] = value;
  return { ...g, tracks: { ...g.tracks, [id]: next } };
}
