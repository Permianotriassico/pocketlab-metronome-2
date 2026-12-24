import { Fragment, type CSSProperties } from 'react';
import type { BeatState } from '../engine/types';
import { matchTemplate, TEMPLATES } from '../practice/templates';
import { actions, useApp } from '../state/store';
import { cx, Key } from './controls';
import { usePlayhead } from './playhead';

const LOOK: Record<BeatState, { name: string; height: string; bar: string }> = {
  accent: { name: '重音', height: '100%', bar: 'bg-amber' },
  normal: { name: '正常', height: '60%', bar: 'bg-jade' },
  ghost: { name: '弱音', height: '24%', bar: 'bg-jade' },
  mute: { name: '静音', height: '0%', bar: '' },
};

const columns = (n: number) => (n <= 7 ? n : n === 8 ? 4 : Math.ceil(n / 2));

function BeatPad({ index, state }: { index: number; state: BeatState }) {
  const active = usePlayhead((h) => h.beat === index);
  const hit = usePlayhead((h) => (h.hitBeat === index && h.beat === index ? h.hitCount : 0));
  const silent = usePlayhead((h) => h.beat === index && h.silent);
  const look = LOOK[state];
  return (
    <button
      type="button"
      onClick={() => actions.cycleBeat(index)}
      aria-label={`第 ${index + 1} 拍：${look.name}，点击切换`}
      data-beat={index}
      data-state={state}
      className={cx(
        'relative min-h-11 overflow-hidden rounded-md bg-panel ring-inset',
        active ? (silent ? 'ring-2 ring-alarm/50' : 'ring-2 ring-ink') : 'ring-1 ring-line',
      )}
    >
      <span
        className={cx('absolute inset-x-0 bottom-0 transition-[height] duration-150', look.bar, active && !silent ? 'opacity-90' : 'opacity-45')}
        style={{ height: look.height }}
      />
      {hit > 0 && (
        <span
          key={hit}
          className={cx('hit absolute inset-0', silent ? 'bg-alarm/30' : state === 'accent' ? 'bg-[#ffe0a0]' : 'bg-[#a8f5cf]')}
        />
      )}
      {/* 深色底牌：格子亮起时文字对比度不变 */}
      <span className="absolute inset-x-0 top-1 flex justify-center">
        <span className="flex flex-col items-center rounded bg-chassis/80 px-1.5 leading-tight text-ink">
          <span className="num text-base font-bold">{index + 1}</span>
          <span className="text-[11px]">{look.name}</span>
        </span>
      </span>
    </button>
  );
}

export function BeatGrid() {
  const beats = useApp((s) => s.settings.timeline.beats);
  const style = { '--cols': columns(beats.length), '--cols-wide': beats.length <= 8 ? beats.length : columns(beats.length) } as CSSProperties;
  return (
    <div className="beat-grid grid h-full max-h-80 auto-rows-fr gap-1.5" style={style}>
      {beats.map((state, i) => (
        <BeatPad key={i} index={i} state={state} />
      ))}
    </div>
  );
}

export function TemplateRow() {
  const t = useApp((s) => s.settings.timeline);
  const current = matchTemplate(t);
  return (
    <div className="scroll-quiet -mx-4 flex shrink-0 gap-1.5 overflow-x-auto px-4 py-0.5">
      {TEMPLATES.map(({ id, label }) => (
        <Fragment key={id}>
          <Key active={current === id} onClick={() => actions.applyTemplate(id)} className="shrink-0">
            {label}
          </Key>
          {id === 'two-four' && (
            <Key active={t.rideOverlay} tone="jade" onClick={actions.toggleRideOverlay} className="shrink-0">
              叠加 Ride
            </Key>
          )}
        </Fragment>
      ))}
    </div>
  );
}
