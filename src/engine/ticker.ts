export const TICK_MS = 25;

/** 25ms 调度脉冲。放在 Worker 里，主线程重绘或后台节流都拖不慢它。 */
export class Ticker {
  private worker: Worker | null = null;
  private fallback: ReturnType<typeof setInterval> | null = null;
  private onTick: () => void;

  constructor(onTick: () => void) {
    this.onTick = onTick;
    try {
      const src = `let id=null;onmessage=e=>{clearInterval(id);id=e.data?setInterval(()=>postMessage(0),${TICK_MS}):null}`;
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      this.worker = new Worker(url);
      this.worker.onmessage = onTick;
      this.worker.onerror = () => {
        // 个别环境禁止 Blob Worker，退回主线程定时器
        this.worker = null;
        if (this.wanted) this.start();
      };
    } catch {
      this.worker = null;
    }
  }

  private wanted = false;

  start(): void {
    this.wanted = true;
    if (this.worker) this.worker.postMessage(true);
    else this.fallback ??= setInterval(this.onTick, TICK_MS);
  }

  stop(): void {
    this.wanted = false;
    this.worker?.postMessage(false);
    if (this.fallback !== null) clearInterval(this.fallback);
    this.fallback = null;
  }
}
