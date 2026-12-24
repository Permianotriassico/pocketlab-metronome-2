import type { Hit, KitId, TrackId } from '../engine/types';
import * as v from './voices';

export interface TrackMix {
  volume: number;
  muted: boolean;
}
export type Mix = Record<TrackId, TrackMix>;

export const KITS: { id: KitId; name: string; hint: string }[] = [
  { id: 'woodblock', name: '暖木鱼', hint: '温和，久听不累' },
  { id: 'jazz', name: '爵士套鼓', hint: 'Ride 加 2、4 拍踩镲' },
  { id: 'crisp', name: '高频脉冲', hint: '2kHz 以上，避开低音乐器' },
  { id: 'rimshot', name: '边击', hint: '木质感，穿透力强' },
  { id: 'mechanical', name: '机械节拍器', hint: '重音带铃声' },
];

const VOICES: Record<TrackId, typeof v.ride> = {
  ride: v.ride, hihat: v.hihat, rimshot: v.rimshot, shaker: v.shaker, kick: v.kick,
};

type KitHit = Extract<Hit, { kind: 'kit' }>;

function playKit(ctx: BaseAudioContext, out: AudioNode, t: number, kit: KitId, h: KitHit): void {
  const { role, level } = h;
  switch (kit) {
    case 'woodblock':
      return v.woodblock(ctx, out, t, level, { accent: 1050, normal: 790, offbeat: 620, sub: 540 }[role]);
    case 'crisp':
      return v.crisp(ctx, out, t, level, { accent: 3900, normal: 2900, offbeat: 2450, sub: 2150 }[role]);
    case 'rimshot':
      if (role === 'accent' || role === 'normal') return v.rimshot(ctx, out, t, level);
      return v.woodblock(ctx, out, t, level * 0.7, role === 'offbeat' ? 1750 : 1500);
    case 'mechanical':
      return v.mechanical(ctx, out, t, level, { accent: 1.12, normal: 1, offbeat: 0.86, sub: 0.78 }[role], role === 'accent');
    case 'jazz':
      // 反拍是 Ride 跳音，三连音与十六分是轻边击，两层同时开也分得清
      if (role === 'offbeat') return v.ride(ctx, out, t, Math.min(0.5, level * 0.55));
      if (role === 'sub') return v.rimshot(ctx, out, t, level * 0.3);
      return h.backbeat ? v.hihat(ctx, out, t, level) : v.ride(ctx, out, t, level);
  }
}

export function playHits(ctx: BaseAudioContext, out: AudioNode, t: number, hits: Hit[], kit: KitId, mix: Mix): void {
  const ride = hits.some((h) => h.kind === 'track' && h.track === 'ride');
  for (const h of hits) {
    if (h.kind === 'track') {
      const m = mix[h.track];
      if (m.muted || m.volume <= 0) continue;
      const g = ctx.createGain();
      g.gain.value = m.volume;
      g.connect(out);
      VOICES[h.track](ctx, g, t, h.level);
    } else {
      // 叠加 Ride 时，爵士套鼓自己的 Ride 让位，避免同一时刻响两遍
      const rideHit = kit === 'jazz' && h.role !== 'sub' && (h.role === 'offbeat' || !h.backbeat);
      if (ride && rideHit) continue;
      playKit(ctx, out, t, kit, h);
    }
  }
}
