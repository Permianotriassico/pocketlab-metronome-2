import { useState } from 'react';
import { groupingsFor, isCompound } from '../../engine/meter';
import { TRACK_IDS, type Denominator, type GroovePreset } from '../../engine/types';
import { GROOVE_CATEGORIES, GROOVES, meterLabel } from '../../groove/library';
import { actions, findGroove, useApp } from '../../state/store';
import { cx, Key, Section, Segmented, SliderRow, Stepper, Switch } from '../controls';
import { TRACK_NAMES } from '../GrooveMatrix';
import { NameForm } from './NameForm';

const QUICK: [number, Denominator][] = [[4, 4], [3, 4], [5, 4], [6, 8], [7, 8], [9, 8], [12, 8]];

export function RhythmPanel() {
  const mode = useApp((s) => s.settings.timeline.mode);
  return mode === 'click' ? <MeterPanel /> : <GroovePanel />;
}

function MeterPanel() {
  const { meter, beats } = useApp((s) => s.settings.timeline);
  const groupings = groupingsFor(meter.numerator);
  const current = beats.map((b) => (b === 'accent' ? 'x' : '.')).join('');
  const pattern = (g: number[]) => g.map((n) => 'x' + '.'.repeat(n - 1)).join('');
  return (
    <>
      <Section title="拍号" aside={<span className="num">{meter.numerator}/{meter.denominator}</span>}>
        <div className="grid grid-cols-4 gap-1.5">
          {QUICK.map(([numerator, denominator]) => (
            <Key
              key={`${numerator}/${denominator}`}
              className="num"
              active={meter.numerator === numerator && meter.denominator === denominator}
              onClick={() => actions.setMeter({ numerator, denominator })}
            >
              {numerator}/{denominator}
            </Key>
          ))}
        </div>
        <Stepper label="每小节格数" min={1} max={16} value={meter.numerator} onChange={(numerator) => actions.setMeter({ ...meter, numerator })} />
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm">每格音符</span>
          <Segmented
            label="分母"
            value={meter.denominator}
            onChange={(denominator) => actions.setMeter({ ...meter, denominator })}
            options={[2, 4, 8, 16].map((d) => ({ value: d as Denominator, label: `1/${d}` }))}
            className="num"
          />
        </div>
        <p className="text-xs leading-relaxed text-dim">
          {isCompound(meter) ? 'BPM 按附点音符计，一拍含 3 格。' : meter.denominator >= 8 ? 'BPM 按四分音符计。' : '一格为一拍。'}
        </p>
      </Section>
      {groupings.length > 0 && (
        <Section title="重音分组">
          <div className="flex flex-wrap gap-1.5">
            {groupings.map((g) => (
              <Key key={g.join()} className="num" active={current === pattern(g)} onClick={() => actions.setGrouping(g)}>
                {g.join('+')}
              </Key>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}

function GrooveItem({ g, onDelete }: { g: GroovePreset; onDelete?: () => void }) {
  const active = useApp((s) => s.settings.timeline.groove.id === g.id);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className={cx('flex items-stretch rounded-md', active && 'bg-key ring-1 ring-amber/70 ring-inset')}>
      <button type="button" onClick={() => actions.selectGroove(g)} aria-pressed={active} className="min-w-0 flex-1 px-3 py-2.5 text-left">
        <span className="flex items-baseline justify-between gap-3">
          <span className={cx('truncate text-sm font-semibold', active && 'text-amber')}>{g.name}</span>
          <span className="tnum shrink-0 text-xs text-dim">{meterLabel(g)} · {g.defaultBpm}</span>
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-dim">{g.description}</span>
      </button>
      {onDelete && (
        <button
          type="button"
          onClick={() => (confirm ? onDelete() : setConfirm(true))}
          onBlur={() => setConfirm(false)}
          aria-label={confirm ? `确认删除 ${g.name}` : `删除 ${g.name}`}
          className="shrink-0 px-3 text-sm text-alarm"
        >
          {confirm ? '再点一次删除' : '删除'}
        </button>
      )}
    </div>
  );
}

function GroovePanel() {
  const groove = useApp((s) => s.settings.timeline.groove);
  const mix = useApp((s) => s.settings.mix);
  const customs = useApp((s) => s.customGrooves);
  const lock = useApp((s) => s.bpmLock);
  const source = findGroove(groove.id);
  const modified = source && JSON.stringify(source.tracks) !== JSON.stringify(groove.tracks);
  return (
    <>
      <Section title="当前节奏型">
        <Switch label="锁住当前 BPM" hint="切换节奏型时保持速度不变，方便对比" on={lock} onToggle={actions.toggleLock} />
        <Switch
          label="低音乐器模式"
          hint="静音底鼓声部，把低频留给贝斯和大提琴"
          on={mix.kick.muted}
          onToggle={() => actions.toggleTrack('kick')}
        />
        <NameForm button="另存为我的节奏型" placeholder={`${groove.name} 改`} onSubmit={actions.saveGroove}>
          {modified && <Key onClick={actions.revertGroove}>还原改动</Key>}
        </NameForm>
      </Section>
      {customs.length > 0 && (
        <Section title="我的节奏型">
          <div className="-mx-2">{customs.map((g) => <GrooveItem key={g.id} g={g} onDelete={() => actions.deleteGroove(g.id)} />)}</div>
        </Section>
      )}
      {GROOVE_CATEGORIES.map((c) => (
        <Section key={c.id} title={c.label}>
          <div className="-mx-2">{GROOVES.filter((g) => g.category === c.id).map((g) => <GrooveItem key={g.id} g={g} />)}</div>
        </Section>
      ))}
    </>
  );
}

export function TrackMixer() {
  const mix = useApp((s) => s.settings.mix);
  return (
    <>
      {TRACK_IDS.map((id) => (
        <div key={id} className="flex items-center gap-2">
          <Key
            label={`${TRACK_NAMES[id]}${mix[id].muted ? '取消静音' : '静音'}`}
            active={mix[id].muted}
            tone="alarm"
            onClick={() => actions.toggleTrack(id)}
            className="!px-2.5 !text-xs"
          >
            静音
          </Key>
          <div className="flex-1">
            <SliderRow
              label={TRACK_NAMES[id]} min={0} max={1} step={0.01} value={mix[id].volume}
              display={mix[id].muted ? '关' : `${Math.round(mix[id].volume * 100)}`}
              onChange={(v) => actions.setTrackVolume(id, v)}
            />
          </div>
        </div>
      ))}
    </>
  );
}
