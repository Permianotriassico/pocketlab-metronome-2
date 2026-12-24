/** 播放时保持屏幕常亮。系统会在页面隐藏时收回锁，回到前台需重新申请。 */
export class WakeLockManager {
  private lock: WakeLockSentinel | null = null;
  private wanted = false;

  set(wanted: boolean): void {
    this.wanted = wanted;
    if (wanted) void this.acquire();
    else {
      void this.lock?.release().catch(() => {});
      this.lock = null;
    }
  }

  async acquire(): Promise<void> {
    if (!this.wanted || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
    if (this.lock && !this.lock.released) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (this.wanted) this.lock = lock;
      else await lock.release();
    } catch {
      // 低电量模式等情况下系统会拒绝，不影响发声
    }
  }
}
