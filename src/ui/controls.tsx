import type { CSSProperties, ReactNode, Ref } from 'react';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

export function Key({
  children, onClick, active, tone = 'amber', className, label, disabled, ref,
}: {
  children: ReactNode;
  onClick: () => void;
  active?: boolean;
  tone?: 'amber' | 'jade' | 'alarm';
  className?: string;
  label?: string;
  disabled?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  const on = { amber: 'text-amber', jade: 'text-jade', alarm: 'text-alarm' }[tone];
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      className={cx(
        'keycap flex min-h-10 items-center justify-center rounded-md px-3 text-sm whitespace-nowrap disabled:opacity-35',
        active ? `${on} ring-1 ring-current ring-inset` : 'text-ink',
        className,
      )}
    >
      {children}
    </button>
  );
}

/** 带指示灯的开关 */
export function Switch({
  label, hint, on, onToggle, tone = 'amber', disabled,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onToggle: () => void;
  tone?: 'amber' | 'jade' | 'alarm';
  disabled?: boolean;
}) {
  const bg = { amber: 'bg-amber', jade: 'bg-jade', alarm: 'bg-alarm' }[tone];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={(e) => {
        // 触摸或鼠标操作后交还焦点，踏板的空格仍然控制启停；键盘操作则保留焦点
        if (e.detail > 0) e.currentTarget.blur();
        onToggle();
      }}
      disabled={disabled}
      className="flex min-h-12 w-full items-center justify-between gap-4 py-1.5 text-left disabled:opacity-35"
    >
      <span>
        <span className="block text-sm">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-relaxed text-dim">{hint}</span>}
      </span>
      <span className={cx('relative h-7 w-12 shrink-0 rounded-md transition-colors', on ? bg : 'bg-[#0e0f10]')}>
        <span className={cx('absolute top-1 h-5 w-5 rounded-[3px] bg-[#d9d6cf] transition-[left]', on ? 'left-6' : 'left-1')} />
      </span>
    </button>
  );
}

export function Slider({
  label, value, min, max, step = 1, onChange, disabled, className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  className?: string;
}) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.valueAsNumber)}
      // 松手后交还焦点，方向键继续控制速度
      onPointerUp={(e) => e.currentTarget.blur()}
      style={{ '--fill': `${Math.min(100, Math.max(0, fill))}%` } as CSSProperties}
      className={className}
    />
  );
}

export function SliderRow({ label, display, ...rest }: { label: string; display: string } & Parameters<typeof Slider>[0]) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr_3.25rem] items-center gap-3">
      <span className="text-sm">{label}</span>
      <Slider label={label} {...rest} />
      <span className="num text-right text-sm text-dim">{display}</span>
    </div>
  );
}

export function Stepper({
  label, value, min, max, step = 1, unit, onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  const move = (d: number) => onChange(Math.min(max, Math.max(min, value + d)));
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      <div className="flex items-center gap-1">
        <Key label={`${label} 减少`} onClick={() => move(-step)} disabled={value <= min} className="w-11 text-lg">−</Key>
        <span className="num w-16 text-center text-base">
          {value}
          {unit && <span className="ml-1 font-sans text-xs text-dim">{unit}</span>}
        </span>
        <Key label={`${label} 增加`} onClick={() => move(step)} disabled={value >= max} className="w-11 text-lg">+</Key>
      </div>
    </div>
  );
}

export function Segmented<T extends string | number>({
  value, options, onChange, label, className,
}: {
  value: T;
  options: { value: T; label: string; disabled?: boolean }[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cx('flex rounded-md bg-[#0e0f10] p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={o.disabled}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'min-h-9 flex-1 rounded px-2.5 text-sm whitespace-nowrap disabled:opacity-35',
            o.value === value ? 'keycap text-amber' : 'text-dim',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-line/60 py-4 first:border-0 first:pt-1">
      <div className="mb-3 flex min-h-6 items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        {aside && <div className="text-sm text-dim">{aside}</div>}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}
