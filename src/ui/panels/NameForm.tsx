import { useState, type ReactNode } from 'react';
import { Key } from '../controls';

/** 点按钮后原位展开的命名输入框。不用 prompt()，它在主屏幕应用里会打断音频。 */
export function NameForm({
  button, placeholder, onSubmit, children,
}: {
  button: string;
  placeholder: string;
  onSubmit: (name: string) => void;
  children?: ReactNode;
}) {
  const [name, setName] = useState<string | null>(null);
  if (name === null) {
    return (
      <div className="flex gap-1.5">
        <Key className="flex-1" onClick={() => setName('')}>{button}</Key>
        {children}
      </div>
    );
  }
  return (
    <form
      className="flex gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(name.trim() || placeholder);
        setName(null);
      }}
    >
      <input
        autoFocus
        aria-label="名称"
        value={name}
        maxLength={60}
        placeholder={placeholder}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setName(null)}
        className="min-h-10 min-w-0 flex-1 rounded-md bg-[#0e0f10] px-3 text-base outline-none placeholder:text-dim/60 focus:ring-1 focus:ring-amber"
      />
      <button type="submit" className="keycap rounded-md px-4 text-sm text-amber">保存</button>
      <Key onClick={() => setName(null)}>取消</Key>
    </form>
  );
}
