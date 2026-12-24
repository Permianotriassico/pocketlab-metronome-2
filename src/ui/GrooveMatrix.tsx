import { useState } from 'react';
import { grooveCells } from '../engine/meter';
import { structureKey } from '../engine/timeline';
import { TRACK_IDS, type GroovePreset, type TrackId } from '../engine/types';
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

interface Page {
  from: number;
  to: number;
  label: string;
}

/** 手机上一页最多 10 步，再多就窄得点不准；按整拍拆页。宽屏每小节一栏。 */
const MAX_STEPS = 10;
function matrixPages(g: GroovePreset, cells: number[], wide: boolean): Page[] {
  const parts = wide ? 1 : Math.min(cells.length, Math.ceil(g.stepsPerBar / MAX_STEPS));
  const pages: Page[] = [];
  for (let bar = 0; bar < g.bars; bar++) {
    let from = bar * g.stepsPerBar;
    for (let n = 0; n < parts; n++) {
      const a = Math.round((n * cells.length) / parts);
      const b = Math.round(((n + 1) * cells.length) / parts);
      const to = from + cells.slice(a, b).reduce((x, y) => x + y, 0);
      const beats = parts > 1 ? `${a + 1}–${b} 拍` : '';
      pages.push({ from, to, label: [g.bars === 2 && `Bar ${bar + 1}`, beats].filter(Boolean).join(' · ') });
      from = to;
    }
  }
  return pages;
}
const range = (p: Page) => Array.from({ length: p.to - p.from }, (_, i) => p.from + i);

export function GrooveMatrix() {
  const groove = useApp((s) => s.settings.timeline.groove);
  const mix = useApp((s) => s.settings.mix);
  const [allTracks, setAllTracks] = useState(false);
  const [page, setPage] = useState(0);
  const [follow, setFollow] = useState(true);
  const wide = useWide();

  const cells = grooveCells(groove);
  const starts = cells.map((_, i) => cells.slice(0, i).reduce((a, b) => a + b, 0));
  const pages = matrixPages(groove, cells, wide);
  const playingPage = usePlayhead((h) => (h.viewStep < 0 ? -1 : pages.findIndex((p) => h.viewStep >= p.from && h.viewStep < p.to)));
  const paged = pages.length > 1 && !wide;
  const shown = follow && playingPage >= 0 ? playingPage : Math.min(page, pages.length - 1);
  const visible = wide ? pages : [pages[shown]];
  const used = TRACK_IDS.filter((id) => groove.tracks[id]?.some((v) => v > 0));
  const tracks = allTracks ? TRACK_IDS : used.length ? used : TRACK_IDS;
  // 编辑时停止自动翻页，免得手指落下的瞬间换了一页
  const stay = () => {
    if (!paged || !follow) return;
    setPage(shown);
    setFollow(false);
  };

  return (
    <div className="flex h-full max-h-96 flex-col gap-1.5">
      <div className="flex items-center gap-1.5 text-xs">
        {paged && (
          <>
            {pages.map((p, i) => (
              <Key
                key={p.from}
                active={shown === i}
                className="!min-h-8 !px-2.5 !text-xs"
                onClick={() => {
                  setPage(i);
                  setFollow(false);
                }}
              >
                {p.label}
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
        {wide && pages.length > 1 && (
          <div className="flex gap-1 text-xs">
            <span className="w-10 shrink-0" />
            {pages.map((p, i) => (
              <span key={p.from} className={cx('flex-1', i > 0 && 'ml-3', i === playingPage ? 'text-amber' : 'text-dim')}>{p.label}</span>
            ))}
          </div>
        )}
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
            {visible.map((p, n) => (
              <div key={p.from} onClickCapture={stay} className={cx('flex min-w-0 flex-1 gap-[3px]', n > 0 && 'ml-3')}>
                {range(p).map((step) => (
                  <StepCell key={step} id={id} step={step} value={groove.tracks[id]?.[step] ?? 0} first={starts.includes(step % groove.stepsPerBar)} />
                ))}
              </div>
            ))}
          </div>
        ))}
        <div className="flex gap-1">
          <span className="w-10 shrink-0" />
          {visible.map((p, n) => (
            <div key={p.from} className={cx('num flex min-w-0 flex-1 gap-[3px] text-center text-[11px] text-dim', n > 0 && 'ml-3')}>
              {range(p).map((step) => (
                <span key={step} className="min-w-0 flex-1">
                  {starts.indexOf(step % groove.stepsPerBar) + 1 || ''}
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
  const waiting = usePlayhead((h) => h.running && h.key !== '' && h.key !== structureKey(t));
  const source = findGroove(t.groove.id);
  const note = !source ? ' · 未保存' : JSON.stringify(source.tracks) !== JSON.stringify(t.groove.tracks) ? ' · 已修改' : '';
  return (
    <div className="flex shrink-0 gap-1.5">
      <Key label="上一个节奏型" className="w-11 text-lg" onClick={() => actions.stepGroove(-1)}>‹</Key>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 rounded-md bg-[#0e0f10] px-3 text-left">
        <span className="block truncate text-sm font-semibold">{t.groove.name}</span>
        <span className={cx('block text-xs', waiting ? 'text-amber' : 'text-dim')}>
          {waiting ? '下一小节切入' : `${meterLabel(t.groove)}${t.groove.bars === 2 ? ' · 2 小节' : ''}${note}`}
        </span>
      </button>
      <Key label="下一个节奏型" className="w-11 text-lg" onClick={() => actions.stepGroove(1)}>›</Key>
    </div>
  );
}
