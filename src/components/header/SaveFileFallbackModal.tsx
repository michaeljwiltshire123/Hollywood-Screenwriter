import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FolderOpen, Save, X } from 'lucide-react';
import { AppThemeConfig } from '../../lib/themePresets';
import { getModalTheme } from '../../lib/modalTheme';

interface SaveFileFallbackModalProps {
  isOpen: boolean;
  defaultFileName: string;
  isIframeBlocked: boolean;
  onConfirm: (chosenFileName: string) => void;
  onCancel: () => void;
  themeConfig?: AppThemeConfig;
}

export const SaveFileFallbackModal: React.FC<SaveFileFallbackModalProps> = ({
  isOpen,
  defaultFileName,
  isIframeBlocked,
  onConfirm,
  onCancel,
  themeConfig,
}) => {
  const [fileName, setFileName] = useState(defaultFileName);
  const m = getModalTheme(themeConfig);

  useEffect(() => {
    if (isOpen) {
      setFileName(defaultFileName.replace(/\.(screenplay|json)$/i, ''));
    }
  }, [isOpen, defaultFileName]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = fileName.trim() || 'screenplay';
    const finalName = /\.(screenplay|json)$/i.test(trimmed) ? trimmed : `${trimmed}.screenplay`;
    onConfirm(finalName);
  };

  return createPortal(
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 backdrop-blur-xs font-sans" style={m.overlayStyle} onClick={onCancel}>
      <form onSubmit={handleSubmit} className="w-full max-w-md rounded-xl border shadow-2xl overflow-hidden" style={m.windowStyle} onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-3.5 border-b flex items-center justify-between" style={m.headerStyle}>
          <div className="flex items-center gap-2">
            <Save className="w-4 h-4 shrink-0" style={m.accentStyle} />
            <h3 className="text-sm font-bold" style={m.accentStyle}>Save Screenplay As</h3>
          </div>
          <button type="button" onClick={onCancel} className="p-1 opacity-70 hover:opacity-100 cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="space-y-1.5">
            <label htmlFor="save-script-filename-input" className="block font-bold">File Name</label>
            <div className="flex items-center gap-2">
              <input
                id="save-script-filename-input"
                type="text"
                autoFocus
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="my_screenplay"
                className="flex-1 px-3 py-2.5 rounded-lg border text-sm font-medium outline-none"
                style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}
              />
              <span className="px-2.5 py-2.5 rounded-lg border font-mono text-xs font-semibold shrink-0" style={m.cardStyle}>.screenplay</span>
            </div>
          </div>

          <div className="p-3 rounded-lg border flex items-start gap-2.5 leading-relaxed" style={m.cardStyle}>
            <FolderOpen className="w-4 h-4 shrink-0 mt-0.5" style={m.accentStyle} />
            <p className="text-[11px]" style={m.mutedStyle}>
              {isIframeBlocked
                ? 'Folder selection is restricted inside this embedded preview window, so saving downloads to your browser folder. Open the published app in a standalone tab or installed desktop app to pick any folder.'
                : 'Your browser saves downloads to its default folder unless "Ask where to save each file" is turned on in your browser settings.'}
            </p>
          </div>

          <div className="pt-1 flex items-center justify-end gap-2">
            <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg border font-semibold cursor-pointer hover:opacity-85" style={m.secondaryBtnStyle}>Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg border font-bold cursor-pointer hover:opacity-90" style={m.primaryBtnStyle}>Save File</button>
          </div>
        </div>
      </form>
    </div>,
    document.body
  );
};
