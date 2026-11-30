import React from 'react';
import { History, BookOpen, Settings } from 'lucide-react';
import { AppThemeConfig } from '../../lib/themePresets';

interface MainBarQuickActionsProps {
  onOpenTableRead?: () => void;
  onOpenHistoryModal: () => void;
  onOpenSettingsModal?: () => void;
  themeConfig?: AppThemeConfig;
}

export const MainBarQuickActions: React.FC<MainBarQuickActionsProps> = ({
  onOpenTableRead,
  onOpenHistoryModal,
  onOpenSettingsModal,
  themeConfig,
}) => {
  const btnStyle: React.CSSProperties = {
    backgroundColor: themeConfig?.sceneCards || '#F4ECE0',
    borderColor: themeConfig?.borders || '#E4D3B9',
    color: themeConfig?.primaryText || '#433422',
  };

  return (
    <>
      {onOpenTableRead && (
        <button
          id="header-table-read-btn"
          onClick={onOpenTableRead}
          className="px-2.5 sm:px-3 py-1.5 min-h-[38px] border rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer active:scale-95 whitespace-nowrap shadow-xs hover:opacity-90"
          style={btnStyle}
          title="Open Table Read Rehearsal Studio"
        >
          <BookOpen className="w-4 h-4 shrink-0" style={{ color: themeConfig?.accentText || '#8C6239' }} />
          <span className="hidden sm:inline">TABLE READ</span>
        </button>
      )}
      <button
        id="header-revisions-btn"
        onClick={onOpenHistoryModal}
        className="px-2.5 sm:px-3 py-1.5 min-h-[38px] border rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer active:scale-95 whitespace-nowrap hover:opacity-90"
        style={btnStyle}
        title="Open Revision History"
      >
        <History className="w-4 h-4 shrink-0" style={{ color: themeConfig?.accentText || '#8C6239' }} />
        <span className="hidden md:inline">REVISIONS</span>
      </button>
      {onOpenSettingsModal && (
        <button
          id="header-settings-btn"
          onClick={onOpenSettingsModal}
          className="px-2.5 py-1.5 min-h-[38px] border rounded-lg text-xs font-bold flex items-center justify-center transition cursor-pointer active:scale-95 shrink-0 hover:opacity-90"
          style={btnStyle}
          title="Settings & Offline App Installation"
          aria-label="Open Settings"
        >
          <Settings className="w-4 h-4 shrink-0" style={{ color: themeConfig?.accentText || '#8C6239' }} />
        </button>
      )}
    </>
  );
};
