import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';

interface QuickAddCharacterInputProps {
  onAdd: (name: string) => void;
  label?: string;
  align?: 'left' | 'between';
  inputStyle?: React.CSSProperties;
  btnStyle?: React.CSSProperties;
  linkClassName?: string;
  linkStyle?: React.CSSProperties;
}

export const QuickAddCharacterInput: React.FC<QuickAddCharacterInputProps> = ({
  onAdd,
  label = '+ Add character',
  align = 'left',
  inputStyle,
  btnStyle,
  linkClassName = 'text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer',
  linkStyle,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState('');

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    onAdd(clean);
    setName('');
    setIsAdding(false);
  };

  if (!isAdding) {
    return (
      <div className={`flex items-center ${align === 'between' ? 'justify-between' : ''}`}>
        <button type="button" onClick={() => setIsAdding(true)} className={linkClassName} style={linkStyle}>
          <Plus className="w-3 h-3 shrink-0" />
          <span>{label.replace(/^\+\s*/, '')}</span>
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-1.5 w-full">
      <input
        type="text"
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') { setIsAdding(false); setName(''); } }}
        placeholder="CHARACTER NAME"
        className="flex-1 min-w-0 px-2 py-1 text-xs font-bold uppercase border rounded-lg focus:outline-none bg-white text-slate-900 border-slate-300"
        style={inputStyle}
      />
      <button
        type="submit"
        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-900 text-white hover:opacity-90 cursor-pointer shrink-0"
        style={btnStyle}
      >
        Add
      </button>
      <button
        type="button"
        onClick={() => { setIsAdding(false); setName(''); }}
        className="p-1 rounded-lg opacity-60 hover:opacity-100 cursor-pointer shrink-0"
        title="Cancel"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </form>
  );
};
