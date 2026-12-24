export interface DroneConfig {
  enabled: boolean;
  /** 0 = C … 11 = B */
  note: number;
  octave: 2 | 3 | 4;
  a4: number;
  volume: number;
}

export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export function droneFrequency(note: number, octave: number, a4: number): number {
  const midi = 12 * (octave + 1) + note;
  return a4 * 2 ** ((midi - 69) / 12);
}

/** 泛音比例与音量。带少量泛音，手机小喇叭放不出基频时也能听出音高。 */
const PARTIALS: [number, number][] = [[1, 0.6], [2, 0.26], [3, 0.12], [4, 0.05]];

export class Drone {
  private oscs: OscillatorNode[] = [];
  private gain: GainNode | null = null;
  private ctx: AudioContext;
  private out: AudioNode;

  constructor(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
  }

  update(cfg: DroneConfig): void {
    const now = this.ctx.currentTime;
    const freq = droneFrequency(cfg.note, cfg.octave, cfg.a4);
    if (!cfg.enabled) {
      this.fadeOut(now);
      return;
    }
    if (!this.gain) {
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.out);
      this.gain = gain;
      this.oscs = PARTIALS.map(([ratio, amp]) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.frequency.value = freq * ratio;
        g.gain.value = amp;
        o.connect(g).connect(gain);
        o.start();
        return o;
      });
    } else {
      this.oscs.forEach((o, i) => o.frequency.setTargetAtTime(freq * PARTIALS[i][0], now, 0.02));
    }
    this.gain.gain.setTargetAtTime(cfg.volume * 0.5, now, 0.08);
  }

  private fadeOut(now: number): void {
    const { gain, oscs } = this;
    if (!gain) return;
    this.gain = null;
    this.oscs = [];
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, 0.06);
    oscs.forEach((o) => o.stop(now + 0.5));
    oscs[0].onended = () => gain.disconnect();
  }
}
