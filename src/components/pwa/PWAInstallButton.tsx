import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../../lib/pwa/usePWAInstall';
import { AppThemeConfig } from '../../lib/themePresets';
import { PWAInstallGuideModal } from './PWAInstallGuideModal';

interface PWAInstallButtonProps {
  themeConfig?: AppThemeConfig;
  variant?: 'header' | 'settings';
  installState?: ReturnType<typeof usePWAInstall>;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header', installState }) => {
  const hookState = usePWAInstall();
  const { isInstallable, isInstalled, isIOS, install } = installState || hookState;
  const [showGuide, setShowGuide] = useState(false);

  const cardBtnStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-card)',
    borderColor: 'var(--border-primary)',
    color: 'var(--text-primary)',
  };

  const primaryBtnStyle: React.CSSProperties = {
    backgroundColor: 'var(--accent-primary)',
    borderColor: 'var(--accent-primary)',
    color: 'var(--accent-text)',
  };

  if (isInstalled) {
    if (variant === 'settings') {
      return <p className="text-[11px] font-medium opacity-75">ReelDraft is installed on this device and ready for offline writing.</p>;
    }
    return null;
  }

  if (isInstallable) {
    return (
      <button
        id={variant === 'header' ? 'header-install-app-btn' : undefined}
        type="button"
        onClick={() => { void install(); }}
        className={variant === 'settings'
          ? 'w-full py-2 px-3 rounded-lg border font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer shadow-xs hover:opacity-90'
          : 'px-2.5 py-1.5 min-h-[38px] border rounded-lg text-xs font-bold flex items-center gap-1.5 transition shrink-0 whitespace-nowrap cursor-pointer hover:opacity-90'}
        style={variant === 'settings' ? primaryBtnStyle : cardBtnStyle}
        title="Install ReelDraft for offline writing and .screenplay file opening"
      >
        <Download className="w-3.5 h-3.5 shrink-0" style={variant === 'settings' ? undefined : { color: 'var(--text-accent)' }} />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS || variant === 'settings') {
    const label = isIOS ? 'Install App' : 'How to Install Offline App';
    return (
      <>
        <button
          id={variant === 'header' ? 'header-install-app-btn' : 'settings-install-guide-btn'}
          type="button"
          onClick={() => setShowGuide(true)}
          className={variant === 'settings'
            ? 'w-full py-2 px-3 rounded-lg border font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer hover:opacity-90'
            : 'px-2.5 py-1.5 min-h-[38px] border rounded-lg text-xs font-bold flex items-center gap-1.5 transition shrink-0 whitespace-nowrap cursor-pointer hover:opacity-90'}
          style={cardBtnStyle}
          title={isIOS ? 'Install ReelDraft on iPhone or iPad' : 'View desktop & offline app installation steps'}
        >
          {isIOS ? (
            <Smartphone className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-accent)' }} />
          ) : (
            <Download className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-accent)' }} />
          )}
          <span>{label}</span>
        </button>
        <PWAInstallGuideModal isOpen={showGuide} isIOS={isIOS} onClose={() => setShowGuide(false)} />
      </>
    );
  }

  return null;
};
