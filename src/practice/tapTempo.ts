export const TAP_RESET_MS = 2500;
const MAX_INTERVALS = 8;
/** 短于此间隔视为误触抖动（约 500 BPM） */
const DEBOUNCE_MS = 120;
const OUTLIER = 0.22;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** 剔除偏离中位数过大的间隔后，做"越新权重越大"的加权平均。 */
export function bpmFromIntervals(intervals: number[]): number | null {
  if (intervals.length === 0) return null;
  const med = median(intervals);
  let sum = 0;
  let weight = 0;
  intervals.forEach((ms, i) => {
    if (intervals.length >= 3 && Math.abs(ms - med) / med > OUTLIER) return;
    const w = i + 1;
    sum += ms * w;
    weight += w;
  });
  return weight ? 60000 / (sum / weight) : 60000 / med;
}

export interface TapResult {
  count: number;
  bpm: number | null;
}

export class TapTempo {
  private last: number | null = null;
  private intervals: number[] = [];
  private count = 0;

  tap(ms: number): TapResult {
    if (this.last !== null) {
      const gap = ms - this.last;
      if (gap < DEBOUNCE_MS && gap >= 0) return this.result();
      if (gap > TAP_RESET_MS || gap < 0) {
        this.reset();
      } else {
        this.intervals.push(gap);
        if (this.intervals.length > MAX_INTERVALS) this.intervals.shift();
        this.dropStaleTempo();
      }
    }
    this.last = ms;
    this.count++;
    return this.result();
  }

  reset(): void {
    this.last = null;
    this.intervals = [];
    this.count = 0;
  }

  /** 连续两次间隔彼此一致、又都明显偏离旧速度：说明用户换了速度，丢掉旧数据。 */
  private dropStaleTempo(): void {
    const n = this.intervals.length;
    if (n < 4) return;
    const [a, b] = this.intervals.slice(-2);
    const old = median(this.intervals.slice(0, -2));
    const agree = Math.abs(a - b) / Math.max(a, b) < 0.1;
    if (agree && Math.abs(a - old) / old > OUTLIER && Math.abs(b - old) / old > OUTLIER) {
      this.intervals = [a, b];
    }
  }

  private result(): TapResult {
    return { count: this.count, bpm: bpmFromIntervals(this.intervals) };
  }
}
