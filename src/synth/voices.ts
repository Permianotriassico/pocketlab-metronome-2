/**
 * 程序化合成的单音色。每次触发创建一组一次性节点，结束后自动断开。
 * 所有包络从极小值起、以指数曲线收尾，避免 Click 噪声。
 */

const SILENT = 0.0001;

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buf);
  }
  return buf;
}

function envelope(ctx: BaseAudioContext, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(SILENT, t);
  g.gain.exponentialRampToValueAtTime(Math.max(SILENT * 2, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(SILENT, t + attack + decay);
  return g;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = Math.min(freq, ctx.sampleRate / 2 - 100);
  f.Q.value = q;
  return f;
}

/** 依次串联，并在声源结束时整体断开。 */
function run(source: AudioScheduledSourceNode, chain: AudioNode[], out: AudioNode, t: number, end: number): void {
  let node: AudioNode = source;
  for (const next of chain) {
    node.connect(next);
    node = next;
  }
  node.connect(out);
  if (source instanceof AudioBufferSourceNode) source.start(t, Math.random() * 0.5);
  else source.start(t);
  source.stop(end);
  source.onended = () => {
    source.disconnect();
    for (const n of chain) n.disconnect();
  };
}

function osc(ctx: BaseAudioContext, type: OscillatorType, freq: number): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  return o;
}

function noise(ctx: BaseAudioContext): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer(ctx);
  s.loop = true;
  return s;
}

function tone(
  ctx: BaseAudioContext, out: AudioNode, t: number,
  o: { type: OscillatorType; freq: number; to?: number; peak: number; attack?: number; decay: number; filters?: BiquadFilterNode[] },
): void {
  const src = osc(ctx, o.type, o.freq);
  const attack = o.attack ?? 0.001;
  if (o.to) {
    src.frequency.setValueAtTime(o.freq, t);
    src.frequency.exponentialRampToValueAtTime(o.to, t + attack + o.decay * 0.5);
  }
  run(src, [...(o.filters ?? []), envelope(ctx, t, o.peak, attack, o.decay)], out, t, t + attack + o.decay + 0.02);
}

function burst(
  ctx: BaseAudioContext, out: AudioNode, t: number,
  o: { filters: BiquadFilterNode[]; peak: number; attack?: number; decay: number },
): void {
  const attack = o.attack ?? 0.001;
  run(noise(ctx), [...o.filters, envelope(ctx, t, o.peak, attack, o.decay)], out, t, t + attack + o.decay + 0.02);
}

// ---------- 套鼓声部 ----------

const RIDE_RATIOS = [1, 1.483, 1.932, 2.546, 2.63, 3.897];

/** 三级力度：重音有铃音和长尾，常规居中，跳音只剩轻触的鼓棒声。 */
export function ride(ctx: BaseAudioContext, out: AudioNode, t: number, level: number): void {
  const tier = level >= 0.9 ? 2 : level > 0.5 ? 1 : 0;
  const decay = [0.13, 0.32, 0.5][tier];
  const bright = [6800, 5600, 4800][tier];

  // 非谐波振荡器簇：金属泛音
  const bus = envelope(ctx, t, 0.16 * level, 0.001, decay);
  const hp = filter(ctx, 'highpass', bright, 0.8);
  hp.connect(bus);
  bus.connect(out);
  const end = t + decay + 0.03;
  let alive = RIDE_RATIOS.length;
  for (const r of RIDE_RATIOS) {
    const o = osc(ctx, 'square', 523 * r);
    o.connect(hp);
    o.start(t);
    o.stop(end);
    o.onended = () => {
      o.disconnect();
      if (--alive === 0) {
        hp.disconnect();
        bus.disconnect();
      }
    };
  }
  // 3.2kHz 鼓棒敲击泛音
  tone(ctx, out, t, { type: 'sine', freq: 3200, peak: [0.07, 0.17, 0.26][tier] * level, decay: [0.02, 0.045, 0.075][tier] });
  // 空气感
  burst(ctx, out, t, { filters: [filter(ctx, 'highpass', 8200)], peak: 0.13 * level, decay: decay * 0.45 });
}

/** 左脚踩镲的 chick */
export function hihat(ctx: BaseAudioContext, out: AudioNode, t: number, level: number): void {
  burst(ctx, out, t, {
    filters: [filter(ctx, 'highpass', 7000, 0.9), filter(ctx, 'lowpass', 10500, 0.6)],
    peak: 1.15 * level,
    decay: 0.045,
  });
  burst(ctx, out, t, { filters: [filter(ctx, 'bandpass', 4300, 2.5)], peak: 0.35 * level, decay: 0.014 });
}

/** 边击 / 响棒 */
export function rimshot(ctx: BaseAudioContext, out: AudioNode, t: number, level: number): void {
  tone(ctx, out, t, { type: 'triangle', freq: 1850, peak: 1.0 * level, decay: 0.06, filters: [filter(ctx, 'bandpass', 1850, 5)] });
  tone(ctx, out, t, { type: 'triangle', freq: 2380, peak: 0.55 * level, decay: 0.04, filters: [filter(ctx, 'bandpass', 2380, 7)] });
  burst(ctx, out, t, { filters: [filter(ctx, 'bandpass', 3000, 1)], peak: 0.45 * level, decay: 0.006 });
}

/** 鼓刷 / 沙锤：12ms 起音，90ms 衰减 */
export function shaker(ctx: BaseAudioContext, out: AudioNode, t: number, level: number): void {
  burst(ctx, out, t, {
    filters: [filter(ctx, 'highpass', 4500), filter(ctx, 'lowpass', 8000)],
    peak: 0.55 * level,
    attack: 0.012,
    decay: 0.09,
  });
}

/** 柔和底鼓：110Hz 滑到 52Hz，音高与音量的时间常数都以 65ms 为准 */
export function kick(ctx: BaseAudioContext, out: AudioNode, t: number, level: number): void {
  const o = osc(ctx, 'sine', 110);
  o.frequency.setValueAtTime(110, t);
  o.frequency.exponentialRampToValueAtTime(52, t + 0.065);
  const g = ctx.createGain();
  g.gain.setValueAtTime(SILENT, t);
  g.gain.exponentialRampToValueAtTime(0.85 * level, t + 0.004);
  g.gain.setTargetAtTime(0, t + 0.01, 0.065);
  run(o, [g], out, t, t + 0.6);
}

// ---------- 点击音色 ----------

export function woodblock(ctx: BaseAudioContext, out: AudioNode, t: number, level: number, freq: number): void {
  tone(ctx, out, t, { type: 'triangle', freq: freq * 1.12, to: freq, peak: 1.3 * level, decay: 0.075, filters: [filter(ctx, 'bandpass', freq, 2)] });
  tone(ctx, out, t, { type: 'sine', freq: freq * 2.42, peak: 0.22 * level, decay: 0.028 });
}

/** 2kHz 以上的极短脉冲，不占低音乐器频段 */
export function crisp(ctx: BaseAudioContext, out: AudioNode, t: number, level: number, freq: number): void {
  tone(ctx, out, t, { type: 'square', freq, peak: 0.5 * level, attack: 0.0005, decay: 0.018, filters: [filter(ctx, 'highpass', 2000), filter(ctx, 'lowpass', 6500)] });
}

export function mechanical(ctx: BaseAudioContext, out: AudioNode, t: number, level: number, pitch: number, bell: boolean): void {
  burst(ctx, out, t, { filters: [filter(ctx, 'bandpass', 1150 * pitch, 6)], peak: 4.5 * level, decay: 0.05 });
  burst(ctx, out, t, { filters: [filter(ctx, 'bandpass', 2700 * pitch, 5)], peak: 2.6 * level, decay: 0.02 });
  if (bell) {
    tone(ctx, out, t, { type: 'sine', freq: 2093, peak: 0.3 * level, decay: 0.42 });
    tone(ctx, out, t, { type: 'sine', freq: 5650, peak: 0.09 * level, decay: 0.2 });
  }
}
