import { useState } from 'react';
import { grooveCells } from '../engine/meter';
import { structureKey } from '../engine/timeline';
import { TRACK_IDS, type TrackId } from '../engine/types';
import { meterLabel, stepLevel } from '../groove/library';
import { actions, findGroove, useApp } from '../state/store';
import { cx, Key } from './controls';
import { usePlayhead } from './playhead';
import { useWide } from './useWide';

export const TRACK_NAMES: Record<TrackId, string> = {
  ride: 'Ride', hihat: '踩镲', rimshot: '边击', shaker: '沙锤', kick: '底鼓',
};
const LEVEL = {
  off: { name: '静音', height: 0, color: '' },
  ghost: { name: '轻奏', height: 34, color: 'bg-jade' },
  normal: { name: '常规', height: 66, color: 'bg-jade' },
  accent: { name: '重音', height: 100, color: 'bg-amber' },
};

function StepCell({ id, step, value, first }: { id: TrackId; step: number; value: number; first: boolean }) {
  const active = usePlayhead((h) => h.step === step);
  const silent = usePlayhead((h) => h.step === step && h.silent);
  const look = LEVEL[stepLevel(value)];
  return (
    <button
      type="button"
      onClick={() => actions.cycleStep(id, step)}
      aria-label={`${TRACK_NAMES[id]} 第 ${step + 1} 步：${look.name}`}
      data-step={step}
      className={cx(
        'relative min-h-5 min-w-0 flex-1 overflow-hidden rounded-[3px]',
        active ? (silent ? 'bg-alarm/35' : 'bg-key-hi') : first ? 'bg-key' : 'bg-panel',
      )}
    >
      <span
        className={cx('absolute inset-x-0 bottom-0', look.color, active && !silent ? 'opacity-100' : 'opacity-50')}
        style={{ height: `${look.height}%` }}
      />
    </button>
  );
}

export function GrooveMatrix() {
  const groove = useApp((s) => s.settings.timeline.groove);
  const mix = useApp((s) => s.settings.mix);
  const [allTracks, setAllTracks] = useState(false);
  const [page, setPage] = useState(0);
  const [follow, setFollow] = useState(true);
  const wide = useWide();
  const playingBar = usePlayhead((h) => (h.running ? h.patternBar : -1));

  const twoBars = groove.bars === 2;
  const shown = !twoBars ? 0 : follow && playingBar >= 0 ? Math.min(playingBar, 1) : page;
  const bars = twoBars && wide ? [0, 1] : [shown];
  const used = TRACK_IDS.filter((id) => groove.tracks[id]?.some((v) => v > 0));
  const tracks = allTracks ? TRACK_IDS : used.length ? used : TRACK_IDS;
  const cells = grooveCells(groove);
  const starts = new Set(cells.map((_, i) => cells.slice(0, i).reduce((a, b) => a + b, 0)));

  return (
    <div className="flex h-full max-h-96 flex-col gap-1.5">
      <div className="flex items-center gap-1.5 text-xs">
        {twoBars && !wide && (
          <>
            {[0, 1].map((b) => (
              <Key
                key={b}
                active={shown === b}
                className="!min-h-8 !text-xs"
                onClick={() => {
                  setPage(b);
                  setFollow(false);
                }}
              >
                Bar {b + 1}
              </Key>
            ))}
            <Key active={follow} tone="jade" className="!min-h-8 !text-xs" onClick={() => setFollow(!follow)}>
              跟随
            </Key>
          </>
        )}
        <Key active={allTracks} className="ml-auto !min-h-8 !text-xs" onClick={() => setAllTracks(!allTracks)}>
          全部声部
        </Key>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1">
        {tracks.map((id) => (
          <div key={id} className={cx('flex min-h-5 flex-1 gap-1', mix[id].muted && 'opacity-35')}>
            <button
              type="button"
              onClick={() => actions.toggleTrack(id)}
              aria-pressed={!mix[id].muted}
              aria-label={`${TRACK_NAMES[id]} 声部${mix[id].muted ? '已静音' : '发声中'}`}
              className={cx('w-10 shrink-0 text-left text-xs', mix[id].muted && 'line-through')}
            >
              {TRACK_NAMES[id]}
            </button>
            {bars.map((bar) => (
              <div key={bar} className={cx('flex min-w-0 flex-1 gap-[3px]', bar === 1 && wide && 'ml-3')}>
                {Array.from({ length: groove.stepsPerBar }, (_, i) => {
                  const step = bar * groove.stepsPerBar + i;
                  return <StepCell key={step} id={id} step={step} value={groove.tracks[id]?.[step] ?? 0} first={starts.has(i)} />;
                })}
              </div>
            ))}
          </div>
        ))}
        <div className="flex gap-1">
          <span className="w-10 shrink-0" />
          {bars.map((bar) => (
            <div key={bar} className={cx('num flex min-w-0 flex-1 gap-[3px] text-center text-[11px] text-dim', bar === 1 && wide && 'ml-3')}>
              {Array.from({ length: groove.stepsPerBar }, (_, i) => (
                <span key={i} className="min-w-0 flex-1">
                  {starts.has(i) ? [...starts].indexOf(i) + 1 : ''}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function GrooveHeader({ onOpen }: { onOpen: () => void }) {
  const t = useApp((s) => s.settings.timeline);
  const customs = useApp((s) => s.customGrooves);
  const waiting = usePlayhead((h) => h.running && h.key !== '' && h.key !== structureKey(t));
  const source = findGroove(t.groove.id);
  const modified = !customs.includes(t.groove) && JSON.stringify(source?.tracks) !== JSON.stringify(t.groove.tracks);
  return (
    <div className="flex shrink-0 gap-1.5">
      <Key label="上一个节奏型" className="w-11 text-lg" onClick={() => actions.stepGroove(-1)}>‹</Key>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 rounded-md bg-[#0e0f10] px-3 text-left">
        <span className="block truncate text-sm font-semibold">{t.groove.name}</span>
        <span className={cx('block text-xs', waiting ? 'text-amber' : 'text-dim')}>
          {waiting ? '下一小节切入' : `${meterLabel(t.groove)}${t.groove.bars === 2 ? ' · 2 小节' : ''}${modified ? ' · 已修改' : ''}`}
        </span>
      </button>
      <Key label="下一个节奏型" className="w-11 text-lg" onClick={() => actions.stepGroove(1)}>›</Key>
    </div>
  );
}
