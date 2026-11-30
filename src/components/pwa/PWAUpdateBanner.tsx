import React from 'react';
import { RefreshCw, X } from 'lucide-react';
import { usePWAUpdate } from '../../lib/pwa/usePWAUpdate';

export const PWAUpdateBanner: React.FC = () => {
  const { needRefresh, applyUpdate, dismissUpdate } = usePWAUpdate();
  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-10 right-4 z-50 flex items-center gap-3 rounded-xl border px-3.5 py-2 text-xs shadow-lg transition-all"
      style={{
        backgroundColor: 'var(--bg-primary)',
        borderColor: 'var(--border-primary)',
        color: 'var(--text-primary)',
      }}
    >
      <span className="font-medium">New update ready — Refresh to update</span>
      <button
        type="button"
        onClick={applyUpdate}
        className="px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90 transition shadow-xs"
        style={{
          backgroundColor: 'var(--accent-primary)',
          borderColor: 'var(--accent-primary)',
          color: 'var(--accent-text)',
        }}
      >
        <RefreshCw className="w-3 h-3 shrink-0" />
        <span>Refresh</span>
      </button>
      <button
        type="button"
        onClick={dismissUpdate}
        className="p-0.5 rounded opacity-65 hover:opacity-100 cursor-pointer"
        aria-label="Dismiss update notification"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
