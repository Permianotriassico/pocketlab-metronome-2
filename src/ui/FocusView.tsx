import { useEffect, useRef } from 'react';
import { meterLabel } from '../groove/library';
import { grooveCells } from '../engine/meter';
import { actions, useApp } from '../state/store';
import { BpmText, GapReadout } from './BpmPanel';
import { Key } from './controls';
import { usePlayhead } from './playhead';

const R = 46;
function arc(from: number, to: number): string {
  const p = (a: number) => {
    const r = (a - 0.25) * 2 * Math.PI;
    return `${(50 + R * Math.cos(r)).toFixed(3)} ${(50 + R * Math.sin(r)).toFixed(3)}`;
  };
  return `M ${p(from)} A ${R} ${R} 0 ${to - from > 0.5 ? 1 : 0} 1 ${p(to)}`;
}

/** 全屏专注视图：隔着谱架用余光也能看清。 */
export function FocusView({ onClose }: { onClose: () => void }) {
  const t = useApp((s) => s.settings.timeline);
  const playing = useApp((s) => s.playing);
  const beat = usePlayhead((h) => h.beat);
  const silent = usePlayhead((h) => h.silent);
  const hit = usePlayhead((h) => (h.hitBeat === h.beat ? h.hitCount : 0));
  const state = usePlayhead((h) => h.beatState);
  const live = usePlayhead((h) => h.beatsInBar);
  const count = live || (t.mode === 'click' ? t.meter.numerator : grooveCells(t.groove).length);
  const accent = state === 'accent' || (t.mode === 'groove' && beat === 0);
  const color = silent
    ? 'var(--color-alarm)'
    : state === 'mute' ? 'var(--color-dim)' : accent ? 'var(--color-amber)' : 'var(--color-jade)';
  const ring = useRef<HTMLButtonElement>(null);

  useEffect(() => ring.current?.focus({ preventScroll: true }), []);

  useEffect(() => {
    const root = document.documentElement;
    // iPhone 不支持网页全屏，覆盖层本身已铺满屏幕
    root.requestFullscreen?.().catch(() => {});
    const onChange = () => {
      if (!document.fullscreenElement) onClose();
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [onClose]);

  const pad = count > 1 ? 0.012 : 0.0005;
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-black p-[max(1rem,env(safe-area-inset-top))_max(1rem,env(safe-area-inset-right))_max(1rem,env(safe-area-inset-bottom))_max(1rem,env(safe-area-inset-left))]" role="dialog" aria-modal="true" aria-label="专注视图">
      <div className="flex items-start justify-between">
        <GapReadout large />
        <Key onClick={onClose} className="!min-h-12 px-5">退出</Key>
      </div>
      <button
        ref={ring}
        type="button"
        onClick={actions.togglePlay}
        aria-label={playing ? '停止' : '开始'}
        className="flex min-h-0 flex-1 items-center justify-center"
      >
        <svg viewBox="0 0 100 100" className="h-full max-h-[100vw] w-full" aria-hidden="true">
          {Array.from({ length: count }, (_, i) => (
            <path
              key={i}
              d={arc(i / count + pad, (i + 1) / count - pad)}
              fill="none"
              strokeWidth={i === beat ? 7 : 5}
              stroke={i === beat ? color : i < beat ? '#5c5f63' : '#2b2d30'}
            />
          ))}
          {hit > 0 && <circle key={hit} className="hit" cx="50" cy="50" r="38" fill={color} opacity="0" style={{ animationDuration: '180ms' }} />}
          <text
            x="50" y="51" textAnchor="middle" dominantBaseline="central" className="num"
            fontSize={playing ? 52 : 20} fontWeight="700" fill={beat >= 0 ? '#fff' : 'var(--color-dim)'}
          >
            {playing ? (beat >= 0 ? beat + 1 : '·') : t.mode === 'click' ? `${t.meter.numerator}/${t.meter.denominator}` : meterLabel(t.groove).replace(' Feel', '')}
          </text>
        </svg>
      </button>
      <div className="flex items-end justify-between">
        <span className="num text-5xl font-bold"><BpmText bpm={t.bpm} /><span className="ml-2 text-lg text-dim">BPM</span></span>
        <span className="text-sm text-dim">{playing ? '轻点圆环停止' : '轻点圆环开始'}</span>
      </div>
    </div>
  );
}

export function FlashOverlay() {
  const on = useApp((s) => s.visualFlash);
  const count = usePlayhead((h) => h.flashCount);
  const kind = usePlayhead((h) => h.flashKind);
  const running = usePlayhead((h) => h.running);
  if (!on || !running || count === 0) return null;
  const color = { accent: 'bg-amber/60', normal: 'bg-jade/40', gap: 'bg-alarm/20' }[kind];
  return <div key={count} aria-hidden="true" className={`hit-screen pointer-events-none fixed inset-0 z-50 ${color}`} />;
}
