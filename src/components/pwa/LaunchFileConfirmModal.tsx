import React from 'react';
import { createPortal } from 'react-dom';
import { FileText, Save, X } from 'lucide-react';

interface LaunchFileConfirmModalProps {
  fileName: string | null;
  onSaveAndOpen: () => void;
  onDiscardAndOpen: () => void;
  onCancel: () => void;
}

export const LaunchFileConfirmModal: React.FC<LaunchFileConfirmModalProps> = ({
  fileName,
  onSaveAndOpen,
  onDiscardAndOpen,
  onCancel,
}) => {
  if (!fileName) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[135] flex items-center justify-center p-4 backdrop-blur-xs font-sans"
      style={{ backgroundColor: 'var(--overlay-bg)' }}
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-xl border p-5 shadow-2xl space-y-4"
        style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-primary)' }}>
          <div className="flex items-center gap-2 font-bold text-sm" style={{ color: 'var(--text-accent)' }}>
            <FileText className="w-4 h-4 shrink-0" />
            <span>Open Launched Screenplay</span>
          </div>
          <button type="button" onClick={onCancel} className="p-1 opacity-75 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed opacity-85">
          You have unsaved changes in your active script. Would you like to save them before opening <strong>{fileName}</strong>?
        </p>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer hover:opacity-85 transition"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onDiscardAndOpen}
            className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer hover:opacity-85 transition"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}
          >
            Discard & Open
          </button>
          <button
            type="button"
            onClick={onSaveAndOpen}
            className="px-3.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90 transition shadow-xs"
            style={{ backgroundColor: 'var(--accent-primary)', borderColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save & Open</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
