import { cellBeats, grooveCells } from '../../engine/meter';
import { grooveSwingGrid, SWING_MAX, SWING_MIN, swingDelayMs, swingLevel, swingRatioLabel } from '../../engine/swing';
import { BPM_MAX, BPM_MIN } from '../../state/settings';
import { actions, useApp } from '../../state/store';
import { KITS } from '../../synth/kit';
import { NOTE_NAMES } from '../../synth/drone';
import { cx, Key, Section, Segmented, Slider, SliderRow, Stepper, Switch } from '../controls';
import { TrackMixer } from './RhythmPanel';

const SWING_STOPS: [number, string][] = [[50, 'Straight'], [58, 'Fast Jazz'], [62, 'Loose'], [66.7, 'Triplet'], [71, 'Heavy']];

export function SwingPanel() {
  const t = useApp((s) => s.settings.timeline);
  const inGroove = t.mode === 'groove';
  const steps = grooveCells(t.groove)[0];
  const grid = inGroove ? grooveSwingGrid(t.groove, t.swingGrid, steps) : t.swingGrid;
  const pairBeats = inGroove
    ? grid === '8th' ? 1 : 0.5
    : cellBeats(t.meter) / swingLevel(t.meter.denominator, t.swingGrid);
  const delay = grid ? swingDelayMs(t.bpm, t.swing, pairBeats) : 0;
  const eighthMeter = !inGroove && t.meter.denominator >= 8;
  return (
    <Section title="Swing 摇摆度" aside={grid ? swingRatioLabel(t.swing) : '固定直拍'}>
      <div className="flex items-end justify-between">
        <span className="tnum text-4xl font-bold text-amber">{t.swing.toFixed(1)}%</span>
        <span className="text-right text-sm text-dim">
          反拍推迟 <span className="num text-ink">{delay.toFixed(0)}</span> ms
        </span>
      </div>
      <Slider label="Swing 百分比" min={SWING_MIN} max={SWING_MAX} step={0.5} value={t.swing} disabled={!grid} onChange={actions.setSwing} />
      <div className="grid grid-cols-5 gap-1.5">
        {SWING_STOPS.map(([v, name]) => (
          <Key key={v} active={t.swing === v} disabled={!grid} onClick={() => actions.setSwing(v)} className="!min-h-12 flex-col !px-0">
            <span className="tnum text-sm">{v}%</span>
            <span className="text-[10px] text-dim">{name}</span>
          </Key>
        ))}
      </div>
      <Segmented
        label="Swing 网格"
        value={grid ?? t.swingGrid}
        onChange={(swingGrid) => actions.timeline({ swingGrid })}
        options={[
          { value: '8th', label: '八分（爵士）', disabled: !grid || (inGroove && steps === 2) },
          { value: '16th', label: '十六分（Funk）', disabled: !grid || (inGroove && steps === 2) },
        ]}
      />
      <p className="text-xs leading-relaxed text-dim">
        {!grid
          ? '这个节奏型固定为直拍，Swing 不起作用。'
          : inGroove
            ? '第一音占一对音的比例。'
            : eighthMeter
              ? '八分音符为一格时，Swing 作用于格内的十六分音符。打开对应细分层或“反拍”才能听到。'
              : '第一音占一对音的比例。打开细分层、“反拍”或“叠加 Ride”才能听到摇摆。'}
      </p>
    </Section>
  );
}

const CYCLES: [number, number][] = [[3, 1], [2, 2], [4, 4], [7, 1]];

export function GapPanel() {
  const gap = useApp((s) => s.settings.timeline.gap);
  const hint = useApp((s) => s.settings.gapVisualHint);
  return (
    <Section title="Gap Click 内在律动检验">
      <Segmented
        label="Gap 模式"
        value={gap.mode}
        onChange={(mode) => actions.setGap({ mode })}
        options={[{ value: 'off', label: '关闭' }, { value: 'cycle', label: '循环静音' }, { value: 'random', label: '随机丢拍' }]}
      />
      {gap.mode === 'cycle' && (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            {CYCLES.map(([p, m]) => (
              <Key key={`${p}${m}`} className="num" active={gap.playBars === p && gap.muteBars === m} onClick={() => actions.setGap({ playBars: p, muteBars: m })}>
                {p}+{m}
              </Key>
            ))}
          </div>
          <Stepper label="发声" unit="小节" min={1} max={16} value={gap.playBars} onChange={(playBars) => actions.setGap({ playBars })} />
          <Stepper label="静音" unit="小节" min={1} max={8} value={gap.muteBars} onChange={(muteBars) => actions.setGap({ muteBars })} />
        </>
      )}
      {gap.mode === 'random' && (
        <>
          <SliderRow label="丢拍概率" min={0} max={0.8} step={0.05} value={gap.dropChance} display={`${Math.round(gap.dropChance * 100)}%`} onChange={(dropChance) => actions.setGap({ dropChance })} />
          <Switch label="强制保留第 1 拍" hint="关闭后每一拍都可能被丢掉" on={gap.keepFirst} onToggle={() => actions.setGap({ keepFirst: !gap.keepFirst })} />
        </>
      )}
      {gap.mode !== 'off' && (
        <Switch
          label="静音时保留视觉提示"
          hint={hint ? '静音处仍有微弱闪烁' : '静音处画面全暗，全靠自己数'}
          tone="alarm"
          on={hint}
          onToggle={() => actions.settings({ gapVisualHint: !hint })}
        />
      )}
    </Section>
  );
}

const LAYER_NAMES: Record<number, [string, string, string, string]> = {
  2: ['二分音符', '四分音符', '四分三连', '八分音符'],
  4: ['四分音符', '八分音符', '三连音', '十六分音符'],
  8: ['八分音符', '十六分音符', '十六分三连', '三十二分'],
  16: ['十六分音符', '三十二分', '三十二分三连', '六十四分'],
};
const LAYERS = ['quarter', 'eighth', 'triplet', 'sixteenth'] as const;

export function SoundPanel() {
  const kit = useApp((s) => s.settings.kit);
  const master = useApp((s) => s.settings.masterVolume);
  const t = useApp((s) => s.settings.timeline);
  const flash = useApp((s) => s.visualFlash);
  const names = LAYER_NAMES[t.meter.denominator];
  return (
    <>
      <Section title="音量">
        <SliderRow label="主音量" min={0} max={1} step={0.01} value={master} display={`${Math.round(master * 100)}`} onChange={(masterVolume) => actions.settings({ masterVolume })} />
      </Section>
      {t.mode === 'click' ? (
        <>
          <Section title="细分层">
            {LAYERS.map((id, i) => (
              <SliderRow
                key={id} label={names[i]} min={0} max={1} step={0.01} value={t.layers[id]}
                display={t.layers[id] ? `${Math.round(t.layers[id] * 100)}` : '关'}
                onChange={(v) => actions.timeline({ layers: { ...t.layers, [id]: v } })}
              />
            ))}
          </Section>
          <Section title="音色">
            <div className="-mx-2">
              {KITS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  aria-pressed={k.id === kit}
                  onClick={() => actions.settings({ kit: k.id })}
                  className={cx('flex min-h-12 w-full items-center justify-between gap-3 rounded-md px-3 text-left', k.id === kit && 'bg-key ring-1 ring-amber/70 ring-inset')}
                >
                  <span className={cx('text-sm font-semibold', k.id === kit && 'text-amber')}>{k.name}</span>
                  <span className="text-xs text-dim">{k.hint}</span>
                </button>
              ))}
            </div>
          </Section>
        </>
      ) : (
        <Section title="声部">
          <TrackMixer />
        </Section>
      )}
      <Section title="画面">
        <Switch label="大屏节拍闪光" hint="整个屏幕随拍闪烁。快速时只闪第 1 拍；光敏感者请勿开启" on={flash} onToggle={actions.toggleFlash} />
      </Section>
    </>
  );
}

export function TrainerPanel() {
  const { trainer: c, bpm } = useApp((s) => s.settings.timeline);
  const steps = Math.ceil(Math.abs(c.targetBpm - c.startBpm) / c.step);
  return (
    <Section title="Speed Trainer 变速训练">
      <Switch label="自动变速" hint="从起始速度出发，按周期逼近目标" on={c.enabled} onToggle={() => actions.setTrainer({ enabled: !c.enabled })} />
      <Stepper label="起始" unit="BPM" min={BPM_MIN} max={BPM_MAX} step={5} value={c.startBpm} onChange={(startBpm) => actions.setTrainer({ startBpm })} />
      <Stepper label="目标" unit="BPM" min={BPM_MIN} max={BPM_MAX} step={5} value={c.targetBpm} onChange={(targetBpm) => actions.setTrainer({ targetBpm })} />
      <Stepper label="每次变化" unit="BPM" min={1} max={50} value={c.step} onChange={(step) => actions.setTrainer({ step })} />
      <Stepper label="每隔" unit={c.unit === 'bars' ? '小节' : '秒'} min={1} max={600} step={c.unit === 'bars' ? 1 : 5} value={c.every} onChange={(every) => actions.setTrainer({ every })} />
      <Segmented
        label="周期单位"
        value={c.unit}
        onChange={(unit) => actions.setTrainer({ unit, every: unit === 'bars' ? 4 : 30 })}
        options={[{ value: 'bars', label: '按小节' }, { value: 'seconds', label: '按秒' }]}
      />
      <Segmented
        label="到达目标后"
        value={c.onReach}
        onChange={(onReach) => actions.setTrainer({ onReach })}
        options={[{ value: 'hold', label: '到达后保持' }, { value: 'stop', label: '到达后停止' }]}
      />
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs leading-relaxed text-dim">
          共变速 <span className="num">{steps}</span> 次{c.onReach === 'stop' ? '，在目标速度再练一个周期后停止' : ''}。
        </p>
        <Key onClick={() => actions.setTrainer({ startBpm: bpm })}>以当前速度起始</Key>
      </div>
    </Section>
  );
}

export function DronePanel() {
  const d = useApp((s) => s.settings.drone);
  const set = (p: Partial<typeof d>) => actions.settings({ drone: { ...d, ...p } });
  return (
    <Section title="基准持续音" aside={<span className="num">{NOTE_NAMES[d.note]}{d.octave}</span>}>
      <Switch label="持续音" hint="不依赖节拍器，可单独开着对音准" tone="jade" on={d.enabled} onToggle={() => set({ enabled: !d.enabled })} />
      <div className="grid grid-cols-6 gap-1.5">
        {NOTE_NAMES.map((n, i) => (
          <Key key={n} active={d.note === i} onClick={() => set({ note: i })} className="!px-0">{n}</Key>
        ))}
      </div>
      <Segmented label="八度" value={d.octave} onChange={(octave) => set({ octave })} options={[2, 3, 4].map((o) => ({ value: o as 2 | 3 | 4, label: `C${o} 八度` }))} />
      <SliderRow label="音量" min={0} max={1} step={0.01} value={d.volume} display={`${Math.round(d.volume * 100)}`} onChange={(volume) => set({ volume })} />
      <SliderRow label="基准音 A4" min={432} max={445} value={d.a4} display={`${d.a4}`} onChange={(a4) => set({ a4 })} />
    </Section>
  );
}
