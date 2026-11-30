import React from 'react';
import { createPortal } from 'react-dom';
import { MonitorDown, X } from 'lucide-react';

interface PWAInstallGuideModalProps {
  isOpen: boolean;
  isIOS: boolean;
  onClose: () => void;
}

export const PWAInstallGuideModal: React.FC<PWAInstallGuideModalProps> = ({ isOpen, isIOS, onClose }) => {
  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 backdrop-blur-xs font-sans"
      style={{ backgroundColor: 'var(--overlay-bg)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border p-5 shadow-2xl space-y-3"
        style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MonitorDown className="w-4 h-4 shrink-0" style={{ color: 'var(--text-accent)' }} />
            <h3 className="text-sm font-bold" style={{ color: 'var(--text-accent)' }}>
              {isIOS ? 'Install on iPhone / iPad' : 'Install Desktop / Offline App'}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <p className="text-xs leading-relaxed opacity-85">
            1. Tap the <strong>Share</strong> icon in Safari.<br />
            2. Scroll down and tap <strong>Add to Home Screen</strong>.
          </p>
        ) : (
          <div className="space-y-2 text-xs leading-relaxed opacity-85">
            <p>
              <strong>1. Published App / Standalone Tab:</strong> When opened directly in Chrome or Edge (for example on GitHub Pages), an <strong>Install App</strong> button appears automatically in the top bar next to <strong>SAVE</strong>, or via the install icon in your address bar.
            </p>
            <p>
              <strong>2. Why it may be hidden here:</strong> Embedded preview windows and local development previews block one-click app installation prompts for security.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2 rounded-lg text-xs font-bold border cursor-pointer hover:opacity-85"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}
        >
          Close
        </button>
      </div>
    </div>,
    document.body
  );
};
