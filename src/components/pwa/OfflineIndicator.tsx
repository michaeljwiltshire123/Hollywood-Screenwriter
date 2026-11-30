import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../lib/pwa/useOnlineStatus';
import { AppThemeConfig } from '../../lib/themePresets';

export const OfflineIndicator: React.FC<{ themeConfig?: AppThemeConfig }> = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-9 left-4 z-40 flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[11px] font-semibold shadow-md"
      style={{
        backgroundColor: 'var(--bg-primary)',
        borderColor: 'var(--border-primary)',
        color: 'var(--text-primary)',
      }}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-accent)' }} />
      <span>Offline Mode — Saving locally on this device</span>
    </div>
  );
};
