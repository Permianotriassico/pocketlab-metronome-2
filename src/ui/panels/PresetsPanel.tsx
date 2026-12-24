import { useRef, useState } from 'react';
import { BUILTIN_PRESETS } from '../../practice/presets';
import type { PracticePreset } from '../../state/settings';
import { actions, useApp } from '../../state/store';
import { cx, Key, Section } from '../controls';
import { NameForm } from './NameForm';

function Row({ name, note, active, onLoad, aside }: { name: string; note: string; active: boolean; onLoad: () => void; aside?: React.ReactNode }) {
  return (
    <div className={cx('flex items-stretch rounded-md', active && 'bg-key ring-1 ring-amber/70 ring-inset')}>
      <button type="button" aria-pressed={active} onClick={onLoad} className="min-w-0 flex-1 px-3 py-2.5 text-left">
        <span className={cx('block truncate text-sm font-semibold', active && 'text-amber')}>{name}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-dim">{note}</span>
      </button>
      {aside}
    </div>
  );
}

function summary(p: PracticePreset): string {
  const t = p.settings.timeline;
  return [
    `${t.bpm} BPM`,
    t.mode === 'groove' ? t.groove.name : `${t.meter.numerator}/${t.meter.denominator}`,
    t.swing > 50 && `Swing ${t.swing}%`,
    t.gap.mode === 'cycle' && `Gap ${t.gap.playBars}+${t.gap.muteBars}`,
    t.gap.mode === 'random' && `丢拍 ${Math.round(t.gap.dropChance * 100)}%`,
  ].filter(Boolean).join(' · ');
}

function UserPreset({ p, first }: { p: PracticePreset; first: boolean }) {
  const active = useApp((s) => s.activePreset === p.id);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <div>
      <Row
        name={p.name} note={summary(p)} active={active} onLoad={() => actions.loadPreset(p)}
        aside={
          <button type="button" aria-expanded={open} aria-label={`${p.name} 的更多操作`} onClick={() => { setOpen(!open); setConfirm(false); }} className="px-4 text-lg text-dim">
            ⋯
          </button>
        }
      />
      {open && (
        <div className="space-y-1.5 px-3 pt-1.5 pb-3">
          <NameForm button="重命名" placeholder={p.name} onSubmit={(name) => actions.renamePreset(p.id, name)}>
            <Key onClick={() => { actions.overwritePreset(p.id); setOpen(false); }}>用当前参数覆盖</Key>
          </NameForm>
          <div className="flex gap-1.5">
            <Key className="flex-1" disabled={first} onClick={() => actions.movePresetUp(p.id)}>上移</Key>
            <Key className="flex-1 !text-alarm" onClick={() => (confirm ? actions.deletePreset(p.id) : setConfirm(true))}>
              {confirm ? '再点一次删除' : '删除'}
            </Key>
          </div>
        </div>
      )}
    </div>
  );
}

export function PresetsPanel() {
  const presets = useApp((s) => s.presets);
  const activeId = useApp((s) => s.activePreset);
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([actions.exportJson()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pocketlab-presets.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const importFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const n = actions.importJson(await f.text());
      setMessage(`已导入 ${n.presets} 个预设、${n.grooves} 个节奏型`);
    } catch {
      setMessage('无法导入：请选择从 PocketLab 导出的 JSON 文件');
    }
  };

  return (
    <>
      <Section title="我的练习清单">
        {presets.length === 0 ? (
          <p className="text-sm leading-relaxed text-dim">还没有保存的预设。调好速度、节奏型和 Gap 后存下来，下次一点就能开始练。</p>
        ) : (
          <div className="-mx-2">{presets.map((p, i) => <UserPreset key={p.id} p={p} first={i === 0} />)}</div>
        )}
        <NameForm button="保存当前参数" placeholder={`练习 ${presets.length + 1}`} onSubmit={actions.savePreset} />
      </Section>
      <Section title="内置练习">
        <div className="-mx-2">
          {BUILTIN_PRESETS.map((p) => (
            <Row key={p.id} name={`${p.name} (${p.timeline.bpm} BPM)`} note={p.note} active={activeId === p.id} onLoad={() => actions.loadBuiltin(p)} />
          ))}
        </div>
      </Section>
      <Section title="备份">
        <div className="flex gap-1.5">
          <Key className="flex-1" onClick={exportFile}>导出 JSON</Key>
          <Key className="flex-1" onClick={() => file.current?.click()}>导入 JSON</Key>
        </div>
        <input
          ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="导入预设文件"
          onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ''; }}
        />
        {message && <p role="status" className="text-sm text-dim">{message}</p>}
      </Section>
    </>
  );
}
