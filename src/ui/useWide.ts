import { useSyncExternalStore } from 'react';

const query = window.matchMedia('(min-width: 1024px)');

/** 桌面与大平板：面板常驻右侧 */
export function useWide(): boolean {
  return useSyncExternalStore(
    (l) => {
      query.addEventListener('change', l);
      return () => query.removeEventListener('change', l);
    },
    () => query.matches,
  );
}
