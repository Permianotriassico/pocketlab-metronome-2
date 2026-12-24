import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { actions, useApp } from '../state/store';
import { BeatGrid, TemplateRow } from './BeatGrid';
import { BpmControls, BpmReadout, QuickRow } from './BpmPanel';
import { cx, Key, Segmented } from './controls';
import { FlashOverlay, FocusView } from './FocusView';
import { GrooveHeader, GrooveMatrix } from './GrooveMatrix';
import { DronePanel, GapPanel, SoundPanel, SwingPanel, TrainerPanel } from './panels/PracticePanels';
import { PresetsPanel } from './panels/PresetsPanel';
import { RhythmPanel } from './panels/RhythmPanel';
import { followPlayback } from './playhead';
import { useWide } from './useWide';

type Tab = 'rhythm' | 'swing' | 'gap' | 'sound' | 'trainer' | 'drone' | 'presets';

const TABS: { id: Tab; label: string; icon: string; Panel: () => ReactNode }[] = [
  { id: 'rhythm', label: '节奏', icon: 'M4 20V9M9 20V4M14 20v-8M19 20V6', Panel: RhythmPanel },
  { id: 'swing', label: 'Swing', icon: 'M3 16c4 0 4-9 9-9s5 9 9 9', Panel: SwingPanel },
  { id: 'gap', label: 'Gap', icon: 'M4 6v12M9 6v12M14 16v2M14 6v2M19 6v12', Panel: GapPanel },
  { id: 'sound', label: '混音', icon: 'M6 4v5M6 14v6M3.5 11.5h5M12 4v9M12 18v2M9.5 15.5h5M18 4v3M18 12v8M15.5 9.5h5', Panel: SoundPanel },
  { id: 'trainer', label: '变速', icon: 'M4 19h4v-4h4v-4h4V7h4M16 4h5v5', Panel: TrainerPanel },
  { id: 'drone', label: '持续音', icon: 'M2 12c2-6 4-6 6 0s4 6 6 0 4-6 6 0', Panel: DronePanel },
  { id: 'presets', label: '预设', icon: 'M4 6h16M4 12h16M4 18h10', Panel: PresetsPanel },
];

function useShortcuts(closeFocus: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el instanceof HTMLInputElement && el.type !== 'range';
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      // 用键盘走到滑块或开关上时，方向键和空格归控件自己用
      const vertical = e.code === 'ArrowUp' || e.code === 'ArrowDown';
      if (vertical && el instanceof HTMLInputElement) return;
      if (e.code === 'Space' && el.role === 'switch') return;
      const nudge = e.shiftKey ? 5 : 1;
      switch (e.code) {
        case 'Space':
          if (!e.repeat) actions.togglePlay();
          break;
        case 'KeyT':
          if (!e.repeat) actions.tap(e.timeStamp);
          break;
        case 'KeyG':
          if (!e.repeat) actions.toggleGap();
          break;
        case 'ArrowUp':
          actions.nudgeBpm(nudge);
          break;
        case 'ArrowDown':
          actions.nudgeBpm(-nudge);
          break;
        case 'Escape':
          closeFocus();
          return;
        default:
          return;
      }
      e.preventDefault();
    };
    // 焦点在按钮上时，空格松开会再触发一次点击，这里拦下
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement && e.target.role !== 'switch') e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [closeFocus]);
}

function Transport() {
  const playing = useApp((s) => s.playing);
  const taps = useApp((s) => s.tapCount);
  return (
    <div className="flex gap-2">
      <button
        type="button"
        onPointerDown={(e) => {
          if (e.button === 0) actions.tap(e.timeStamp);
        }}
        // 键盘回车触发的 click 没有对应的 pointerdown
        onClick={(e) => e.detail === 0 && actions.tap(e.timeStamp)}
        aria-label="点击测速"
        className="keycap flex h-16 flex-[2] items-center justify-center gap-2 rounded-lg text-xl font-bold"
        data-testid="tap"
      >
        TAP
        {taps > 0 && <span className="num text-base text-amber">{taps}</span>}
      </button>
      <button
        type="button"
        onClick={actions.togglePlay}
        aria-label={playing ? '停止' : '开始'}
        className={cx(
          'flex h-16 flex-[3] items-center justify-center gap-3 rounded-lg text-xl font-bold text-chassis shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] active:brightness-90',
          playing ? 'bg-[#d9d6cf]' : 'bg-amber',
        )}
        data-testid="play"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
          {playing ? <rect x="5" y="5" width="14" height="14" rx="1.5" /> : <path d="M7 4v16l13-8z" />}
        </svg>
        {playing ? '停止' : '开始'}
      </button>
    </div>
  );
}

export function App() {
  const mode = useApp((s) => s.settings.timeline.mode);
  const playing = useApp((s) => s.playing);
  const wide = useWide();
  const [tab, setTab] = useState<Tab | null>(null);
  const [focus, setFocus] = useState(false);
  const focusKey = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const interrupted = useApp((s) => s.interrupted);
  const closeFocus = useCallback(() => setFocus(false), []);
  useShortcuts(closeFocus);
  useEffect(() => {
    if (playing) followPlayback();
  }, [playing]);
  // 关闭专注视图后焦点回到入口按钮；打开面板后焦点进入面板
  useEffect(() => {
    if (!focus) return;
    return () => focusKey.current?.focus({ preventScroll: true });
  }, [focus]);
  useEffect(() => {
    if (!wide && tab) panelRef.current?.focus({ preventScroll: true });
  }, [wide, tab]);
  const closePanel = () => {
    document.getElementById(`tab-${tab}`)?.focus({ preventScroll: true });
    setTab(null);
  };

  const openTab = tab ?? (wide ? 'rhythm' : null);
  const current = TABS.find((t) => t.id === openTab);
  const panel = current && (
    <div ref={panelRef} tabIndex={-1} role="region" aria-label={`${current.label}面板`} className="flex h-full flex-col bg-panel outline-none">
      {!wide && (
        <div className="flex shrink-0 items-center justify-between border-b border-line/60 px-4 py-1.5">
          <span className="text-sm text-dim">{current.label}</span>
          <Key className="!min-h-9" onClick={closePanel}>收起</Key>
        </div>
      )}
      <div key={current.id} className="scroll-quiet min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
        <current.Panel />
      </div>
    </div>
  );

  const tabs = (
    <nav aria-label="功能面板" className="flex shrink-0">
      {TABS.map((t) => (
        <button
          key={t.id}
          id={`tab-${t.id}`}
          type="button"
          aria-pressed={openTab === t.id}
          onClick={() => setTab(openTab === t.id && !wide ? null : t.id)}
          className={cx('flex min-h-13 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px]', openTab === t.id ? 'text-amber' : 'text-dim')}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={t.icon} />
          </svg>
          {t.label}
        </button>
      ))}
    </nav>
  );

  return (
    <div className="mx-auto flex h-dvh max-w-[90rem] pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <div inert={focus} className="flex min-w-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)] short:grid short:grid-cols-2 short:grid-rows-[auto_1fr_auto_auto] lg:px-10 lg:py-6">
        <header className="flex shrink-0 items-center gap-2 px-4 pt-2">
          <Segmented
            label="模式"
            value={mode}
            onChange={actions.setMode}
            options={[{ value: 'click', label: '节拍' }, { value: 'groove', label: '节奏型' }]}
            className="w-44"
          />
          <h1 className="hidden flex-1 text-center text-sm text-dim lg:block">PocketLab Metronome</h1>
          <Key ref={focusKey} className="ml-auto !min-h-11" onClick={() => setFocus(true)}>专注</Key>
        </header>
        <div className="shrink-0 px-4 pt-1">
          <BpmReadout />
        </div>
        <main className="relative min-h-0 flex-1 short:col-start-2 short:row-span-4 short:row-start-1">
          <div inert={!wide && !!panel} className="scroll-quiet flex h-full flex-col gap-1.5 overflow-y-auto px-4 pt-1.5 pb-1 lg:gap-4">
            <BpmControls />
            <QuickRow />
            {mode === 'click' ? <TemplateRow /> : <GrooveHeader onOpen={() => setTab('rhythm')} />}
            <div className="min-h-24 flex-1">{mode === 'click' ? <BeatGrid /> : <GrooveMatrix />}</div>
          </div>
          {!wide && panel && <div className="absolute inset-0 z-10 rounded-t-lg">{panel}</div>}
        </main>
        <div className="shrink-0 px-4 pt-1">
          <Transport />
        </div>
        {!wide && tabs}
      </div>
      {wide && (
        <aside inert={focus} className="my-6 mr-10 flex w-[26rem] shrink-0 flex-col overflow-hidden rounded-lg bg-panel">
          {tabs}
          <div className="min-h-0 flex-1">{panel}</div>
        </aside>
      )}
      {focus && <FocusView onClose={closeFocus} />}
      <FlashOverlay />
      {interrupted && (
        <div role="status" className="pointer-events-none fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-50 rounded-md bg-alarm px-4 py-3 text-center text-sm font-semibold text-black">
          声音被系统打断，轻触屏幕恢复
        </div>
      )}
    </div>
  );
}
