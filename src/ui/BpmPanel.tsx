import { useState } from 'react';
import { bpmUnit } from '../engine/meter';
import { grooveSwingGrid } from '../engine/swing';
import { matchTemplate } from '../practice/templates';
import { BPM_MAX, BPM_MIN } from '../state/settings';
import { actions, useApp } from '../state/store';
import { cx, Key, Slider } from './controls';
import { usePlayhead } from './playhead';

const UNIT = { half: '二分音符', quarter: '四分音符', 'dotted-quarter': '附点四分', 'dotted-eighth': '附点八分' };

export function GapReadout({ large }: { large?: boolean }) {
  const mode = useApp((s) => s.settings.timeline.gap.mode);
  const hint = useApp((s) => s.settings.gapVisualHint);
  const phase = usePlayhead((h) => h.gap?.phase ?? '');
  // 盲打时不逐小节递增，否则数字变化本身就在报小节线
  const count = usePlayhead((h) => (h.gap ? `${h.gap.phase === 'gap' && !hint ? '–' : h.gap.index}/${h.gap.total}` : ''));
  const bar = usePlayhead((h) => h.bar);
  const running = usePlayhead((h) => h.running);
  const silent = usePlayhead((h) => h.silent && h.gap === null);

  let word = '小节';
  let value = running ? String(bar + 1) : '–';
  if (mode === 'cycle') {
    word = phase === 'gap' ? 'GAP' : 'PLAY';
    value = count || '–';
  } else if (mode === 'random') {
    word = silent && hint ? 'DROP' : '随机';
  }
  const alarm = word === 'GAP' || word === 'DROP';
  return (
    <div className={cx(alarm ? 'text-alarm' : mode === 'cycle' && running ? 'text-jade' : 'text-dim')} data-testid="gap">
      <div className={large ? 'text-xl' : 'text-xs'}>{word}</div>
      <div className={cx('num font-bold', large ? 'text-5xl' : 'text-xl')}>{value}</div>
    </div>
  );
}

/** 等宽字体的小数点占整格，收紧两侧间距。 */
export function BpmText({ bpm }: { bpm: number }) {
  const [whole, decimal] = String(bpm).split('.');
  return decimal ? <>{whole}<span className="mr-[-0.3em] ml-[-0.04em]">.</span>{decimal}</> : <>{whole}</>;
}

export function BpmReadout() {
  const bpm = useApp((s) => s.settings.timeline.bpm);
  const unit = useApp((s) => {
    const t = s.settings.timeline;
    return bpmUnit(t.mode === 'click' ? t.meter : t.groove.timeSignature);
  });
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    const v = parseFloat(draft ?? '');
    if (Number.isFinite(v)) actions.setBpm(v);
    setDraft(null);
  };

  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
      <div className="pb-2">
        <GapReadout />
      </div>
      {draft === null ? (
        <button
          type="button"
          onClick={() => setDraft('')}
          aria-label={`速度 ${bpm} BPM，点击输入`}
          className="num text-[clamp(4rem,21vw,5.75rem)] leading-none font-bold lg:text-[7.5rem]"
          data-testid="bpm"
        >
          <BpmText bpm={bpm} />
        </button>
      ) : (
        <input
          autoFocus
          inputMode="decimal"
          enterKeyHint="done"
          aria-label="输入速度"
          placeholder={String(bpm)}
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') setDraft(null);
          }}
          className="num h-[clamp(4rem,21vw,5.75rem)] w-[5.4ch] rounded-md bg-[#0e0f10] text-center text-[clamp(2.75rem,15vw,4.25rem)] leading-none font-bold text-amber outline-none placeholder:text-dim/40 lg:h-[7.5rem] lg:text-[5.5rem]"
        />
      )}
      <div className="pb-2 text-right text-dim">
        <div className="text-xs">{UNIT[unit]}</div>
        <div className="num text-xl font-bold">BPM</div>
      </div>
    </div>
  );
}

export function BpmControls() {
  const bpm = useApp((s) => s.settings.timeline.bpm);
  const k = 'num min-w-0 flex-1 !px-0 text-base';
  return (
    <div className="shrink-0">
      <div className="flex gap-1.5">
        <Key label="减 5 BPM" className={k} onClick={() => actions.nudgeBpm(-5)}>−5</Key>
        <Key label="减 1 BPM" className={k} onClick={() => actions.nudgeBpm(-1)}>−1</Key>
        <Key label="半速" className={k} onClick={() => actions.scaleBpm(0.5)}>÷2</Key>
        <Key label="倍速" className={k} onClick={() => actions.scaleBpm(2)}>×2</Key>
        <Key label="加 1 BPM" className={k} onClick={() => actions.nudgeBpm(1)}>+1</Key>
        <Key label="加 5 BPM" className={k} onClick={() => actions.nudgeBpm(5)}>+5</Key>
      </div>
      <Slider label="速度" min={BPM_MIN} max={BPM_MAX} value={bpm} onChange={actions.setBpm} className="mt-1 block" />
    </div>
  );
}

function QuickSwitch({ on, label, detail, onClick, tone, disabled }: {
  on: boolean; label: string; detail: string; onClick: () => void; tone: 'amber' | 'jade' | 'alarm'; disabled?: boolean;
}) {
  const led = { amber: 'bg-amber', jade: 'bg-jade', alarm: 'bg-alarm' }[tone];
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      disabled={disabled}
      className="keycap flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-2.5 text-left disabled:opacity-35"
    >
      <span className={cx('h-5 w-1.5 shrink-0 rounded-full', on ? led : 'bg-[#0e0f10]')} />
      <span className="min-w-0 truncate text-sm font-semibold">{label}</span>
      <span className="tnum ml-auto truncate text-xs text-dim">{detail}</span>
    </button>
  );
}

export function QuickRow() {
  const t = useApp((s) => s.settings.timeline);
  const twoFour = t.mode === 'click' ? matchTemplate(t) === 'two-four' : t.groove.id === 'two-four-hat';
  const straight = t.mode === 'groove' && grooveSwingGrid(t.groove, t.swingGrid, t.groove.stepsPerBar === 16 ? 4 : 2) === null;
  const { gap } = t;
  return (
    <div className="flex shrink-0 gap-1.5">
      <QuickSwitch on={twoFour} label="2 & 4" detail="" onClick={actions.toggleTwoFour} tone="amber" />
      <QuickSwitch
        on={!straight && t.swing > 50}
        disabled={straight}
        label="Swing"
        detail={straight ? '直拍' : t.swing > 50 ? `${t.swing}%` : ''}
        onClick={actions.toggleSwing}
        tone="jade"
      />
      <QuickSwitch
        on={gap.mode !== 'off'}
        label="Gap"
        detail={gap.mode === 'cycle' ? `${gap.playBars}+${gap.muteBars}` : gap.mode === 'random' ? `${Math.round(gap.dropChance * 100)}%` : ''}
        onClick={actions.toggleGap}
        tone="alarm"
      />
    </div>
  );
}
