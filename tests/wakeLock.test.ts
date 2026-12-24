import { afterEach, expect, it, vi } from 'vitest';
import { WakeLockManager } from '../src/engine/wakeLock';

afterEach(() => vi.unstubAllGlobals());

it('连续快速启停后不会遗留屏幕常亮锁', async () => {
  const locks: { released: boolean }[] = [];
  const pending: (() => void)[] = [];
  const request = () =>
    new Promise((resolve) => {
      pending.push(() => {
        const lock = { released: false, release: async () => void (lock.released = true) };
        locks.push(lock);
        resolve(lock);
      });
    });
  vi.stubGlobal('document', { visibilityState: 'visible' });
  vi.stubGlobal('navigator', { wakeLock: { request } });
  const flush = async () => {
    pending.splice(0).forEach((f) => f());
    await new Promise((r) => setTimeout(r));
  };

  const m = new WakeLockManager();
  m.set(true);
  m.set(false);
  m.set(true);
  await flush();
  expect(locks.filter((l) => !l.released)).toHaveLength(1);
  m.set(false);
  await flush();
  expect(locks.every((l) => l.released)).toBe(true);

  m.set(true);
  await flush();
  expect(locks.filter((l) => !l.released)).toHaveLength(1);
});
