import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ScreenplayDocument,
  ScreenplayElement,
  ElementType,
  CursorPosition,
  RevisionHistoryItem,
  TitlePage,
} from './types';
import { INITIAL_SAMPLE_SCRIPT } from './lib/sampleScript';
import { saveScriptToDB, loadScriptFromDB } from './lib/dbPersistence';
import {
  generateDocxExport,
  parseUploadedFile,
  calculatePageEstimate,
  extractScenes,
  extractCharacters,
} from './lib/screenplayUtils';
import { exportScreenplayPdf } from './lib/pdf/exportScreenplayPdf';
import { withProjectExportMetadata } from './lib/exportBranding';
import { triggerScriptPrint } from './lib/printScript';
import { getElementTypeFromKeyboardEvent } from './lib/screenplayShortcuts';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { FormattingToolbar } from './components/FormattingToolbar';
import { NavigatorSidePanel } from './components/NavigatorSidePanel';
import { ScreenplayEditor } from './components/ScreenplayEditor';
import { resolveThemeConfig } from './lib/themePresets';
import { getModalTheme } from './lib/modalTheme';
import { TitlePageModal } from './components/TitlePageModal';
import { RevisionHistoryModal } from './components/RevisionHistoryModal';
import { SettingsModal } from './components/SettingsModal';
import { DebugDashboardModal } from './components/DebugDashboardModal';
import { PomodoroAlertModal } from './components/PomodoroAlertModal';
import { BreakGameModal } from './components/break_games/BreakGameModal';
import { harvestScriptWords } from './components/break_games/scriptWordHarvester';
import { GameLockoutModal } from './components/GameLockoutModal';
import {
  getStoredGameCooldownUntil,
  setGameCooldown,
  calculateRemainingCooldown,
  clearGameCooldown,
} from './lib/gameCooldownManager';
import { TableReadModal } from './components/TableReadModal';
import { ProductionScheduleModal } from './components/production/ProductionScheduleModal';
import { FocusGoalModal } from './components/FocusGoalModal';
import { FocusSummaryModal } from './components/FocusSummaryModal';
import { FocusTopBar } from './components/FocusTopBar';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import { useLaunchQueue } from './lib/pwa/useLaunchQueue';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { LaunchFileConfirmModal } from './components/pwa/LaunchFileConfirmModal';
import { PWAUpdateBanner } from './components/pwa/PWAUpdateBanner';
import { SaveFileFallbackModal } from './components/header/SaveFileFallbackModal';

export default function App() {
  const [script, setScript] = useState<ScreenplayDocument>(INITIAL_SAMPLE_SCRIPT);
  const themeConfig = resolveThemeConfig(script.theme);
  const mt = getModalTheme(themeConfig);
  const [activeElementId, setActiveElementId] = useState<string | null>(
    INITIAL_SAMPLE_SCRIPT.elements[0]?.id || null
  );
  const [activeType, setActiveType] = useState<ElementType>(
    INITIAL_SAMPLE_SCRIPT.elements[0]?.type || 'SCENE HEADING'
  );
  const [cursorPos, setCursorPos] = useState<CursorPosition | null>(null);

  const [importBannerMessage, setImportBannerMessage] = useState<string | null>(null);

  // App states
  const [latencyMs, setLatencyMs] = useState<number>(1);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(new Date());

  // RAM-Only History (Max 20 items)
  const [history, setHistory] = useState<ScreenplayDocument[]>([INITIAL_SAMPLE_SCRIPT]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const isDirtyRef = useRef<boolean>(false);
  isDirtyRef.current = isDirty;
  const [pendingLaunchFile, setPendingLaunchFile] = useState<{ handle: any; file: File } | null>(null);
  const [pendingSaveFallback, setPendingSaveFallback] = useState<{
    doc: ScreenplayDocument;
    defaultFileName: string;
    isIframeBlocked: boolean;
  } | null>(null);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [editorFont, setEditorFont] = useState<'Courier Prime' | 'Courier New'>('Courier Prime');

  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--bg-primary', themeConfig.workspaceBackdrop);
    root.setProperty('--bg-card', themeConfig.sceneCards);
    root.setProperty('--border-primary', themeConfig.borders);
    root.setProperty('--text-primary', themeConfig.primaryText);
    root.setProperty('--text-accent', themeConfig.accentText);
    root.setProperty('--accent-primary', themeConfig.accentButtons);
    root.setProperty('--accent-text', '#FFFFFF');
    root.setProperty('--overlay-bg', themeConfig.isDark ? 'rgba(15, 18, 24, 0.84)' : 'rgba(42, 34, 24, 0.45)');
  }, [themeConfig]);

  // File System Access API handles
  const [fileHandle, setFileHandle] = useState<any>(null);
  const [linkedFileName, setLinkedFileName] = useState<string | null>(() => {
    try {
      return localStorage.getItem('screenwriter_linked_filename');
    } catch {
      return null;
    }
  });

  const handleUndo = () => {
    if (historyIndex > 0) {
      const newIdx = historyIndex - 1;
      const prevDoc = history[newIdx];
      setHistoryIndex(newIdx);
      setScript(prevDoc);
      setIsDirty(true);
      if (prevDoc.elements[0]) {
        setActiveElementId(prevDoc.elements[0].id);
        setActiveType(prevDoc.elements[0].type);
      }
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const newIdx = historyIndex + 1;
      const nextDoc = history[newIdx];
      setHistoryIndex(newIdx);
      setScript(nextDoc);
      setIsDirty(true);
      if (nextDoc.elements[0]) {
        setActiveElementId(nextDoc.elements[0].id);
        setActiveType(nextDoc.elements[0].type);
      }
    }
  };

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  // Side Panel & Modals State (Hidden by default)
  const [isSidePanelOpen, setIsSidePanelOpen] = useState<boolean>(false);
  const [isTitlePageOpen, setIsTitlePageOpen] = useState<boolean>(true); // Fresh load opens Title Page modal automatically
  const [titlePageModalMode, setTitlePageModalMode] = useState<'startup' | 'form'>('startup');
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isDebugOpen, setIsDebugOpen] = useState<boolean>(false);
  const [isTableReadOpen, setIsTableReadOpen] = useState<boolean>(false);
  const [isProductionScheduleOpen, setIsProductionScheduleOpen] = useState<boolean>(false);

  // Focus Sprint Goal state
  const [isFocusGoalModalOpen, setIsFocusGoalModalOpen] = useState<boolean>(false);
  const [isFocusSummaryOpen, setIsFocusSummaryOpen] = useState<boolean>(false);
  const [focusTargetMins, setFocusTargetMins] = useState<number>(45);
  const [focusTargetWords, setFocusTargetWords] = useState<number>(500);
  const [focusInitialWordCount, setFocusInitialWordCount] = useState<number>(0);
  const [focusElapsedSeconds, setFocusElapsedSeconds] = useState<number>(0);
  const [focusGoalHitTimeSeconds, setFocusGoalHitTimeSeconds] = useState<number | null>(null);
  const [focusHasCelebrated, setFocusHasCelebrated] = useState<boolean>(false);

  // Pomodoro & Break Suite state
  const [pomodoroSeconds, setPomodoroSeconds] = useState<number>(2700); // 45 minutes
  const [isPomodoroRunning, setIsPomodoroRunning] = useState<boolean>(true);
  const [isPomodoroAlertOpen, setIsPomodoroAlertOpen] = useState<boolean>(false);
  const [isBreakGameOpen, setIsBreakGameOpen] = useState<boolean>(false);
  const [isGameLockoutOpen, setIsGameLockoutOpen] = useState<boolean>(false);
  const [gameCooldownUntil, setGameCooldownUntil] = useState<number>(() =>
    getStoredGameCooldownUntil()
  );
  const [gameCooldownSeconds, setGameCooldownSeconds] = useState<number>(() =>
    calculateRemainingCooldown(getStoredGameCooldownUntil())
  );
  const [playedGames, setPlayedGames] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('screenwriter_played_games');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  // 10-Minute Focus Sprint Cooldown ticker
  useEffect(() => {
    if (gameCooldownUntil <= 0) return;
    const interval = setInterval(() => {
      const remaining = calculateRemainingCooldown(gameCooldownUntil);
      setGameCooldownSeconds(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [gameCooldownUntil]);

  const handleOpenBreakGames = useCallback(() => {
    const remaining = calculateRemainingCooldown(gameCooldownUntil);
    if (remaining > 0) {
      setGameCooldownSeconds(remaining);
      setIsGameLockoutOpen(true);
    } else {
      setIsBreakGameOpen(true);
    }
  }, [gameCooldownUntil]);

  const handleCloseBreakGames = useCallback((triggerCooldown: boolean = true) => {
    setIsBreakGameOpen(false);
    if (triggerCooldown) {
      const until = setGameCooldown(600); // 10 minutes focus block
      setGameCooldownUntil(until);
      setGameCooldownSeconds(600);
    }
  }, []);

  // Revisions in RAM
  const [revisions, setRevisions] = useState<RevisionHistoryItem[]>([]);

  // Jump function ref for scene navigation
  const jumpFnRef = useRef<((idx: number) => void) | null>(null);

  // Script Ref for background tasks without causing re-renders
  const scriptRef = useRef(script);
  useEffect(() => {
    scriptRef.current = script;
  }, [script]);

  const activeElementIdRef = useRef(activeElementId);
  useEffect(() => {
    activeElementIdRef.current = activeElementId;
  }, [activeElementId]);

  // Pomodoro & Focus Sprint timer effect
  useEffect(() => {
    if (!isPomodoroRunning) return;
    const timer = setInterval(() => {
      setPomodoroSeconds((prev) => {
        if (prev <= 1) {
          setIsPomodoroRunning(false);
          playDingSound();
          if (isFocusMode) {
            setIsFocusSummaryOpen(true);
          } else {
            setIsPomodoroAlertOpen(true);
          }
          return 0;
        }
        return prev - 1;
      });

      if (isFocusMode) {
        setFocusElapsedSeconds((prevElapsed) => {
          const nextElapsed = prevElapsed + 1;
          const currentWords = calculatePageEstimate(scriptRef.current.elements).totalWords;
          const net = Math.max(0, currentWords - focusInitialWordCount);
          if (net >= focusTargetWords && !focusHasCelebrated) {
            setFocusHasCelebrated(true);
            setFocusGoalHitTimeSeconds(nextElapsed);
            playCelebratoryChime();
          }
          return nextElapsed;
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isPomodoroRunning, isFocusMode, focusInitialWordCount, focusTargetWords, focusHasCelebrated]);

  function playCelebratoryChime() {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const tones = [
        { freq: 523.25, time: 0 },
        { freq: 659.25, time: 100 },
        { freq: 783.99, time: 200 },
        { freq: 1046.50, time: 300 },
      ];
      tones.forEach(({ freq, time }) => {
        setTimeout(() => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.3, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.6);
        }, time);
      });
    } catch (e) {
      console.error('AudioContext chime error', e);
    }
  }

  function playDingSound() {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const playTone = (freq: number, delay: number) => {
        setTimeout(() => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.3, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.8);
        }, delay);
      };
      playTone(523.25, 0);
      playTone(659.25, 200);
      playTone(783.99, 400);
      playTone(1046.50, 600);
    } catch (e) {
      console.error('AudioContext error', e);
    }
  }

  // --- FILE SYSTEM ACCESS API & OVERWRITE SOVEREIGNTY ---
  const hiddenFileInputRef = useRef<HTMLInputElement>(null);

  const processImportedFile = async (file: File): Promise<ScreenplayDocument> => {
    const fileName = file.name.toLowerCase();
    const text = await file.text();

    if (fileName.endsWith('.screenplay') || fileName.endsWith('.json')) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.elements)) {
          return {
            ...parsed,
            id: parsed.id || `script-${Date.now()}`,
            title: parsed.title || file.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').toUpperCase(),
            elements: parsed.elements,
            titlePage: parsed.titlePage || {
              title: parsed.title || 'UNTITLED',
              credit: 'Written by',
              author: parsed.author || 'Author Name',
              source: '',
              contact: '',
              date: new Date().toLocaleDateString(),
              draftColor: 'White Draft',
            },
          };
        }
      } catch (e) {
        console.warn('File has .screenplay or .json extension but is not valid JSON, using text parser fallback.', e);
      }
    }

    const parsedElems = await parseUploadedFile(file);
    const titleClean = file.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').toUpperCase();

    return {
      id: `script-${Date.now()}`,
      title: titleClean,
      author: 'Author Name',
      description: `Imported from ${file.name}`,
      draftStatus: 'DRAFT',
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      titlePage: {
        title: titleClean,
        credit: 'Written by',
        author: 'Author Name',
        source: `Based on story from ${file.name}`,
        contact: '',
        date: new Date().toLocaleDateString(),
        draftColor: 'White Draft',
      },
      elements: parsedElems,
    };
  };

  const saveScriptToFileHandle = async (targetHandle: any, doc: ScreenplayDocument) => {
    try {
      const writable = await targetHandle.createWritable();
      await writable.write(JSON.stringify(withProjectExportMetadata(doc), null, 2));
      await writable.close();
      setIsDirty(false);
      setLastSavedAt(new Date());
      setFileHandle(targetHandle);
      setLinkedFileName(targetHandle.name);
      try {
        localStorage.setItem('screenwriter_linked_filename', targetHandle.name);
      } catch (e) {}
      setImportBannerMessage(`Saved changes directly to "${targetHandle.name}".`);
      setTimeout(() => setImportBannerMessage(null), 3000);
      return true;
    } catch (err: any) {
      console.error('File system write error:', err);
      return await saveFileWithPicker(doc);
    }
  };

  const triggerFallbackDownload = (doc: ScreenplayDocument = script, customFileName?: string) => {
    const fileName = customFileName || `${(doc.title || 'screenplay').toLowerCase().replace(/[^a-z0-9]/g, '_')}.screenplay`;
    const blob = new Blob([JSON.stringify(withProjectExportMetadata(doc), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setIsDirty(false);
    setLastSavedAt(new Date());
    setImportBannerMessage(`Saved "${fileName}".`);
    setTimeout(() => setImportBannerMessage(null), 3000);
  };

  const openSaveFallbackModal = (doc: ScreenplayDocument, isIframeBlocked: boolean) => {
    const defaultFileName = `${(doc.title || 'screenplay').toLowerCase().replace(/[^a-z0-9]/g, '_')}.screenplay`;
    setPendingSaveFallback({ doc, defaultFileName, isIframeBlocked });
  };

  const saveFileWithPicker = async (doc: ScreenplayDocument = script) => {
    if ('showSaveFilePicker' in window) {
      try {
        const options = {
          suggestedName: `${(doc.title || 'screenplay').toLowerCase().replace(/[^a-z0-9]/g, '_')}.screenplay`,
          types: [
            {
              description: 'Screenplay File (*.screenplay)',
              accept: { 'application/json': ['.screenplay', '.json'] },
            },
          ],
        };
        const handle = await (window as any).showSaveFilePicker(options);
        await saveScriptToFileHandle(handle, doc);
        return true;
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.error('Save file picker error:', err);
          const isIframeBlocked = err.name === 'SecurityError' || !!err.message?.includes('subframe');
          openSaveFallbackModal(doc, isIframeBlocked);
        }
        return false;
      }
    } else {
      openSaveFallbackModal(doc, false);
      return false;
    }
  };

  const openFileWithHandle = async (handle: any, file: File) => {
    const loadedDoc = await processImportedFile(file);
    setScript(loadedDoc);
    if (loadedDoc.elements && loadedDoc.elements[0]) {
      setActiveElementId(loadedDoc.elements[0].id);
      setActiveType(loadedDoc.elements[0].type);
    }
    setHistory([loadedDoc]);
    setHistoryIndex(0);
    setFileHandle(handle);
    setLinkedFileName(handle?.name || file.name);
    try {
      localStorage.setItem('screenwriter_linked_filename', handle?.name || file.name);
    } catch (e) {}
    setIsDirty(false);
    setLastSavedAt(new Date());

    const fileNameLower = file.name.toLowerCase();
    if (!fileNameLower.endsWith('.screenplay') && !fileNameLower.endsWith('.json')) {
      setIsTitlePageOpen(true);
      setImportBannerMessage(`Story "${loadedDoc.title}" imported! Confirm Title Page details.`);
    } else {
      setImportBannerMessage(`Opened project "${loadedDoc.title}" (${handle?.name || file.name}).`);
      setTimeout(() => setImportBannerMessage(null), 4000);
    }
  };

  useLaunchQueue(async (handle, file) => {
    if (isDirtyRef.current) {
      setPendingLaunchFile({ handle, file });
      return;
    }
    await openFileWithHandle(handle, file);
  });

  const loadNativeFile = async () => {
    if ('showOpenFilePicker' in window) {
      try {
        const options = {
          types: [
            {
              description: 'Screenplay Files (*.screenplay, *.json, *.pdf, *.docx, *.fountain, *.fdx, *.txt)',
              accept: {
                'application/json': ['.screenplay', '.json'],
                'text/plain': ['.txt', '.fountain'],
                'application/pdf': ['.pdf'],
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
              },
            },
          ],
          multiple: false,
        };
        const [handle] = await (window as any).showOpenFilePicker(options);
        const file = await handle.getFile();
        await openFileWithHandle(handle, file);
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.error('Open file error:', err);
          hiddenFileInputRef.current?.click();
        }
      }
    } else {
      hiddenFileInputRef.current?.click();
    }
  };

  const handleSaveProject = async () => {
    const currentDoc = scriptRef.current;
    if (fileHandle) {
      await saveScriptToFileHandle(fileHandle, currentDoc);
    } else {
      await saveFileWithPicker(currentDoc);
    }
  };

  const handleSaveAsProject = async () => {
    const currentDoc = scriptRef.current;
    await saveFileWithPicker(currentDoc);
  };

  // Keyboard shortcut Ctrl + S / Cmd + S for Overwrite Sovereignty & Ctrl + O / Cmd + O for Open
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = typeof navigator !== 'undefined' && navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      if (cmdOrCtrl && e.key.toLowerCase() === 's') {
        e.preventDefault();
        const currentDoc = scriptRef.current;
        if (e.shiftKey) {
          saveFileWithPicker(currentDoc);
        } else if (fileHandle) {
          saveScriptToFileHandle(fileHandle, currentDoc);
        } else {
          saveFileWithPicker(currentDoc);
        }
      } else if (cmdOrCtrl && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        loadNativeFile();
      } else if (e.altKey && e.key !== 'Tab') {
        const targetType = getElementTypeFromKeyboardEvent(e);
        if (targetType) {
          const currentDoc = scriptRef.current;
          const currentActiveId = activeElementIdRef.current || currentDoc.elements[0]?.id;
          if (currentActiveId) {
            e.preventDefault();
            const updated = {
              ...currentDoc,
              elements: (currentDoc?.elements || []).map((elem) =>
                elem.id === currentActiveId ? { ...elem, type: targetType } : elem
              ),
            };
            handleScriptChange(updated);
            setActiveType(targetType);
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [fileHandle]);

  // Exit Leash: beforeunload warning if there are unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes! Save to Drive or Export before leaving.';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Initial load from IndexedDB / LocalStorage Local-First Store
  useEffect(() => {
    let isMounted = true;
    loadScriptFromDB().then((saved) => {
      if (isMounted && saved && saved.elements && saved.elements.length > 0) {
        setScript(saved);
        setHistory([saved]);
        setHistoryIndex(0);
        if (saved.elements[0]) {
          setActiveElementId(saved.elements[0].id);
          setActiveType(saved.elements[0].type);
        }
      }
    });
    return () => { isMounted = false; };
  }, []);

  // Local-First Keystroke Handler with History Cap (Max 20), Dirty State & IndexedDB Atomic Persistence
  const handleScriptChange = useCallback((updated: ScreenplayDocument) => {
    setHistory((prev) => {
      const newStack = prev.slice(0, historyIndex + 1);
      const updatedStack = [...newStack, updated];
      if (updatedStack.length > 20) {
        return updatedStack.slice(updatedStack.length - 20);
      }
      return updatedStack;
    });
    setHistoryIndex((prev) => Math.min(prev + 1, 19));
    setScript(updated);
    setIsDirty(true);
    setLastSavedAt(new Date());
    saveScriptToDB(updated);
  }, [historyIndex]);

  // Revision Snapshot (RAM only)
  const saveSnapshot = useCallback(() => {
    const rev: RevisionHistoryItem = {
      id: `rev-${Date.now()}`,
      scriptId: script.id,
      timestamp: new Date().toISOString(),
      label: `Snapshot - ${script.elements.length} elements`,
      elementCount: script.elements.length,
      elements: [...script.elements],
    };
    setRevisions((prev) => [rev, ...prev].slice(0, 20));
  }, [script]);

  // Rollback Revision
  const handleRollback = (rev: RevisionHistoryItem) => {
    const updated: ScreenplayDocument = {
      ...script,
      elements: [...rev.elements],
      updatedAt: new Date().toISOString(),
    };
    handleScriptChange(updated);
    if (updated.elements[0]) {
      setActiveElementId(updated.elements[0].id);
      setActiveType(updated.elements[0].type);
    }
  };

  // Title update
  const handleUpdateTitle = (newTitle: string) => {
    handleScriptChange({
      ...script,
      title: newTitle,
      titlePage: { ...script.titlePage, title: newTitle },
      updatedAt: new Date().toISOString(),
    });
  };

  // Draft status update
  const handleUpdateDraftStatus = (status: ScreenplayDocument['draftStatus']) => {
    handleScriptChange({
      ...script,
      draftStatus: status,
      updatedAt: new Date().toISOString(),
    });
  };

  // Start New Script
  const handleStartNewScript = async (customTitlePage?: TitlePage) => {
    const defaultDate = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const finalTitlePage: TitlePage = {
      title: customTitlePage?.title?.trim() || 'UNTITLED SCREENPLAY',
      credit: customTitlePage?.credit?.trim() || 'Written by',
      author: customTitlePage?.author?.trim() || '',
      source: customTitlePage?.source?.trim() || '',
      contact: customTitlePage?.contact?.trim() || '',
      date: customTitlePage?.date?.trim() || defaultDate,
      draftColor: customTitlePage?.draftColor?.trim() || 'White Draft',
    };

    const newDoc: ScreenplayDocument = {
      id: `script-${Date.now()}`,
      title: finalTitlePage.title || 'UNTITLED SCREENPLAY',
      author: finalTitlePage.author || '',
      description: 'A new screenplay.',
      draftStatus: 'DRAFT',
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      titlePage: finalTitlePage,
      elements: [
        {
          id: `elem-${Date.now()}-1`,
          type: 'SCENE HEADING',
          content: '',
          sceneNumber: '1',
        },
      ],
    };
    setScript(newDoc);
    setActiveElementId(newDoc.elements[0].id);
    setActiveType(newDoc.elements[0].type);
    setHistory([newDoc]);
    setHistoryIndex(0);
    setFileHandle(null);
    setLinkedFileName(null);
    setIsDirty(true);
    setLastSavedAt(new Date());
    saveScriptToDB(newDoc);
  };

  // Load Sample Script
  const handleOpenSampleScript = async () => {
    setScript(INITIAL_SAMPLE_SCRIPT);
    setActiveElementId(INITIAL_SAMPLE_SCRIPT.elements[0].id);
    setActiveType(INITIAL_SAMPLE_SCRIPT.elements[0].type);
    setHistory([INITIAL_SAMPLE_SCRIPT]);
    setHistoryIndex(0);
    setFileHandle(null);
    setIsDirty(true);
  };

  // Title Page Save
  const handleSaveTitlePage = async (updatedTitlePage: TitlePage) => {
    const updatedDoc: ScreenplayDocument = {
      ...script,
      titlePage: updatedTitlePage,
      title: updatedTitlePage.title || script.title,
      author: updatedTitlePage.author || script.author,
      updatedAt: new Date().toISOString(),
    };
    handleScriptChange(updatedDoc);
    if (fileHandle) {
      await saveScriptToFileHandle(fileHandle, updatedDoc);
    } else {
      await saveFileWithPicker(updatedDoc);
    }
  };

  // Export handlers
  const handleExport = async (format: 'pdf' | 'docx' | 'screenplay' | 'print' | 'actor-pdf') => {
    saveSnapshot();

    if (format === 'pdf' || format === 'actor-pdf') {
      try {
        exportScreenplayPdf(script, format === 'actor-pdf');
        setIsDirty(false);
      } catch (err: any) {
        alert(`PDF export failed: ${err.message || 'Unknown error'}`);
      }
      return;
    }

    if (format === 'print') {
      triggerScriptPrint(script);
      return;
    }

    if (format === 'screenplay') {
      if (fileHandle) {
        await saveScriptToFileHandle(fileHandle, script);
      } else {
        await saveFileWithPicker(script);
      }
      return;
    }

    if (format === 'docx') {
      try {
        const blob = await generateDocxExport(script);
        const url = URL.createObjectURL(blob);
        const filename = `${script.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}.docx`;
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setIsDirty(false);
      } catch (err: any) {
        alert(`Word export failed: ${err.message}`);
      }
    }
  };

  // Fallback Input File Import Handler
  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const loadedDoc = await processImportedFile(file);

      setScript(loadedDoc);
      if (loadedDoc.elements && loadedDoc.elements[0]) {
        setActiveElementId(loadedDoc.elements[0].id);
        setActiveType(loadedDoc.elements[0].type);
      }
      setHistory([loadedDoc]);
      setHistoryIndex(0);
      setIsDirty(false);
      setLastSavedAt(new Date());

      const fileNameLower = file.name.toLowerCase();
      if (!fileNameLower.endsWith('.screenplay') && !fileNameLower.endsWith('.json')) {
        setIsTitlePageOpen(true);
        setImportBannerMessage(`Story "${loadedDoc.title}" imported! Confirm Title Page details.`);
      } else {
        setImportBannerMessage(`Opened project "${loadedDoc.title}".`);
        setTimeout(() => setImportBannerMessage(null), 4000);
      }
    } catch (err: any) {
      alert(`Import failed: ${err.message}`);
    }
    e.target.value = '';
  };

  const handleToggleFocusMode = () => {
    if (isFocusMode) {
      setIsFocusMode(false);
    } else {
      setIsFocusGoalModalOpen(true);
    }
  };

  const handleStartFocusSprint = (mins: number, words: number) => {
    const currentWords = calculatePageEstimate(script.elements).totalWords;
    setFocusTargetMins(mins);
    setFocusTargetWords(words);
    setFocusInitialWordCount(currentWords);
    setFocusElapsedSeconds(0);
    setFocusGoalHitTimeSeconds(null);
    setFocusHasCelebrated(false);
    setPomodoroSeconds(mins * 60);
    setIsPomodoroRunning(true);
    setIsFocusMode(true);
    setIsFocusGoalModalOpen(false);
  };

  return (
    <div
      className="h-screen w-screen overflow-hidden flex flex-col pt-14 font-sans selection:bg-amber-400 selection:text-slate-950 transition-colors"
      style={{
        backgroundColor: themeConfig.workspaceBackdrop,
        color: themeConfig.primaryText,
      }}
    >
      {/* Hidden File Input for Native Open Fallback */}
      <input
        type="file"
        ref={hiddenFileInputRef}
        accept=".screenplay,.json,.pdf,.docx,.fdx,.fountain,.txt"
        onChange={handleImport}
        className="hidden"
      />

      {/* Header */}
      <Header
        script={script}
        onUpdateTitle={handleUpdateTitle}
        onUpdateDraftStatus={handleUpdateDraftStatus}
        isSidePanelOpen={isSidePanelOpen}
        onToggleSidePanel={() => setIsSidePanelOpen(!isSidePanelOpen)}
        onOpenTitlePage={() => {
          setTitlePageModalMode('form');
          setIsTitlePageOpen(true);
        }}
        onOpenHistoryModal={() => setIsHistoryModalOpen(true)}
        onOpenSettingsModal={() => setIsSettingsOpen(true)}
        onOpenDebugModal={() => setIsDebugOpen(true)}
        onNewScript={handleStartNewScript}
        onLoadSample={handleOpenSampleScript}
        onExport={handleExport}
        onImport={handleImport}
        latencyMs={latencyMs}
        draftModeActive={false}
        onToggleDraftMode={() => {}}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={canUndo}
        canRedo={canRedo}
        isFocusMode={isFocusMode}
        onToggleFocusMode={handleToggleFocusMode}
        pomodoroSeconds={pomodoroSeconds}
        onOpenBreakModal={handleOpenBreakGames}
        gameCooldownSeconds={gameCooldownSeconds}
        isPomodoroRunning={isPomodoroRunning}
        onTogglePomodoro={() => setIsPomodoroRunning(!isPomodoroRunning)}
        onSetPomodoroMinutes={(mins) => setPomodoroSeconds(mins * 60)}
        onOpenTableRead={() => setIsTableReadOpen(true)}
        onOpenProductionSchedule={() => setIsProductionScheduleOpen(true)}
        linkedFileName={linkedFileName}
        hasFileHandle={!!fileHandle}
        isDirty={isDirty}
        onSave={handleSaveProject}
        onSaveAs={handleSaveAsProject}
        onOpenProject={loadNativeFile}
        currentThemePreset={themeConfig.basePreset}
        onSelectThemePreset={(preset) =>
          handleScriptChange({
            ...script,
            theme: { preset, basePreset: preset, scriptPaperColor: undefined, scriptTextColor: undefined },
          })
        }
        onCustomPaperColor={(color) =>
          handleScriptChange({
            ...script,
            theme: {
              ...(script.theme || { preset: themeConfig.basePreset }),
              preset: themeConfig.basePreset,
              basePreset: themeConfig.basePreset,
              scriptPaperColor: color,
            },
          })
        }
        onCustomTextColor={(color) =>
          handleScriptChange({
            ...script,
            theme: {
              ...(script.theme || { preset: themeConfig.basePreset }),
              preset: themeConfig.basePreset,
              basePreset: themeConfig.basePreset,
              scriptTextColor: color,
            },
          })
        }
        currentPaperColor={themeConfig.scriptPaper}
        currentTextColor={themeConfig.scriptText}
        themeConfig={themeConfig}
      />

      {/* Top Sleek Dual Progress Bars during Focus Mode */}
      {isFocusMode && (
        <FocusTopBar
          targetMins={focusTargetMins}
          targetWords={focusTargetWords}
          netWords={Math.max(0, calculatePageEstimate(script.elements).totalWords - focusInitialWordCount)}
          elapsedSeconds={focusElapsedSeconds}
          onExitFocus={() => setIsFocusMode(false)}
          onFinishEarly={() => setIsFocusSummaryOpen(true)}
          themeConfig={themeConfig}
        />
      )}

      {/* Main Container below Header with Independent Scrolling */}
      <div className="h-[calc(100vh-3.5rem)] overflow-hidden flex flex-row w-full relative z-0">
        {/* Mobile/Tablet Backdrop overlay for drawer mode (< lg) */}
        {isSidePanelOpen && !isFocusMode && (
          <div
            className="fixed inset-0 top-[3.5rem] z-30 lg:hidden cursor-pointer"
            style={mt.overlayStyle}
            onClick={() => setIsSidePanelOpen(false)}
          />
        )}

        {isSidePanelOpen && !isFocusMode && (
          <div
            className="fixed inset-y-0 left-0 top-[3.5rem] bottom-0 z-40 w-[88vw] max-w-sm sm:w-96 border-r shadow-2xl transition-all duration-300 flex flex-col lg:static lg:inset-auto lg:top-auto lg:bottom-auto lg:z-30 lg:h-full lg:w-80 xl:w-96 lg:shrink-0 lg:shadow-none"
            style={{
              backgroundColor: themeConfig.sidebarPanel,
              borderColor: themeConfig.borders,
            }}
          >
            <NavigatorSidePanel
              script={script}
              isOpen={isSidePanelOpen && !isFocusMode}
              onClose={() => setIsSidePanelOpen(false)}
              onJumpToElementIndex={(idx) => {
                if (jumpFnRef.current) jumpFnRef.current(idx);
                // On mobile / tablet screens (< 1024px), close the drawer after jumping so the editor is instantly visible
                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                  setIsSidePanelOpen(false);
                }
              }}
              onChangeScript={handleScriptChange}
              revisions={revisions}
              onRollbackRevision={handleRollback}
              onOpenProductionSchedule={() => setIsProductionScheduleOpen(true)}
              themeConfig={themeConfig}
            />
          </div>
        )}

        <div
          className="h-full flex-1 flex flex-col min-w-0 overflow-hidden transition-colors"
          style={{ backgroundColor: themeConfig.workspaceBackdrop }}
        >
          {importBannerMessage && (
            <div className="border-b px-4 py-2 text-xs font-mono flex items-center justify-between z-20 shrink-0" style={mt.headerStyle}>
              <span className="truncate font-semibold">{importBannerMessage}</span>
              <button
                onClick={() => setImportBannerMessage(null)}
                className="font-bold ml-3 text-sm shrink-0 cursor-pointer hover:opacity-75"
                style={mt.accentStyle}
              >
                ✕
              </button>
            </div>
          )}

          <div className="shrink-0 z-30 relative overflow-visible">
            <FormattingToolbar
              activeType={activeType}
              onChangeType={(newType) => {
                if (activeElementId) {
                  const updated = {
                    ...script,
                    elements: (script?.elements || []).map((e) => (e.id === activeElementId ? { ...e, type: newType } : e)),
                  };
                  handleScriptChange(updated);
                  setActiveType(newType);
                }
              }}
              onAddElement={(type) => {
                const newId = `elem-${Date.now()}`;
                const newElem: ScreenplayElement = { id: newId, type, content: '' };
                const updated = { ...script, elements: [...(script?.elements || []), newElem] };
                handleScriptChange(updated);
                setActiveElementId(newId);
                setActiveType(type);
              }}
              activeElementIndex={(script?.elements || []).findIndex((e) => e.id === activeElementId)}
              totalElements={(script?.elements || []).length}
              onOpenProject={loadNativeFile}
              onImport={handleImport}
              onNewScript={handleStartNewScript}
              onLoadSample={handleOpenSampleScript}
              onExport={handleExport}
              onSaveAs={handleSaveAsProject}
              themeConfig={themeConfig}
            />
          </div>

          <div className="h-full flex-1 overflow-y-auto relative min-h-0">
            <ScreenplayEditor
              script={script}
              onChangeScript={handleScriptChange}
              activeElementId={activeElementId}
              setActiveElementId={setActiveElementId}
              activeType={activeType}
              setActiveType={setActiveType}
              cursorPos={cursorPos}
              setCursorPos={setCursorPos}
              themeConfig={themeConfig}
              onJumpRef={(fn) => {
                jumpFnRef.current = fn;
              }}
            />
          </div>

          {/* Footer Status Bar (Hidden in Focus Mode) */}
          {!isFocusMode && (
            <div
              className="shrink-0 z-10 border-t transition-colors"
              style={{
                backgroundColor: themeConfig.topBottomBars,
                borderColor: themeConfig.borders,
              }}
            >
              <Footer
                script={script}
                latencyMs={latencyMs}
                lastSavedAt={lastSavedAt}
                onEmergencyExport={() => handleExport('docx')}
                isDirty={isDirty}
                linkedFileName={linkedFileName}
                hasFileHandle={!!fileHandle}
                onRelinkFile={loadNativeFile}
                themeConfig={themeConfig}
              />
            </div>
          )}
        </div>
      </div>

      {/* Physical Modals */}
      <TitlePageModal
        isOpen={isTitlePageOpen}
        onClose={() => setIsTitlePageOpen(false)}
        mode={titlePageModalMode}
        titlePage={script.titlePage}
        onSave={handleSaveTitlePage}
        onStartNewScript={handleStartNewScript}
        onLoadFile={handleImport}
        onOpenSampleScript={handleOpenSampleScript}
        onLoadNativeFile={'showOpenFilePicker' in window ? loadNativeFile : undefined}
        themeConfig={themeConfig}
      />

      <RevisionHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        revisions={revisions}
        onRollback={handleRollback}
        onCreateSnapshot={saveSnapshot}
        themeConfig={themeConfig}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        editorFont={editorFont}
        onUpdateFont={setEditorFont}
        themeConfig={themeConfig}
      />

      <DebugDashboardModal
        isOpen={isDebugOpen}
        onClose={() => setIsDebugOpen(false)}
        script={script}
        latencyMs={latencyMs}
        themeConfig={themeConfig}
      />

      <PomodoroAlertModal
        isOpen={isPomodoroAlertOpen}
        onSnooze={() => setIsPomodoroAlertOpen(false)}
        onDismiss={() => setIsPomodoroAlertOpen(false)}
        gameCooldownSeconds={gameCooldownSeconds}
        onOpenGame={() => {
          setIsPomodoroAlertOpen(false);
          handleOpenBreakGames();
        }}
        themeConfig={themeConfig}
      />

      <BreakGameModal
        isOpen={isBreakGameOpen}
        onClose={() => handleCloseBreakGames(true)}
        onGetBackToWork={() => {
          handleCloseBreakGames(true);
          setIsPomodoroRunning(true);
        }}
        playedGames={playedGames}
        onGameCompleted={(gameId) => {
          if (!playedGames.includes(gameId)) {
            const updated = [...playedGames, gameId];
            setPlayedGames(updated);
            try {
              localStorage.setItem('screenwriter_played_games', JSON.stringify(updated));
            } catch (e) {
              console.error('Local storage save error', e);
            }
          }
        }}
        themeConfig={themeConfig}
        scriptWords={isBreakGameOpen ? harvestScriptWords(script.elements) : []}
      />

      <GameLockoutModal
        isOpen={isGameLockoutOpen}
        onClose={() => setIsGameLockoutOpen(false)}
        remainingSeconds={gameCooldownSeconds}
        themeConfig={themeConfig}
        onResetCooldown={() => {
          setGameCooldownUntil(0);
          setGameCooldownSeconds(0);
          clearGameCooldown();
        }}
      />

      <TableReadModal
        isOpen={isTableReadOpen}
        onClose={() => setIsTableReadOpen(false)}
        script={script}
        themeConfig={themeConfig}
      />

      <ProductionScheduleModal
        isOpen={isProductionScheduleOpen}
        onClose={() => setIsProductionScheduleOpen(false)}
        script={script}
        scenes={extractScenes(script.elements)}
        characters={extractCharacters(script.elements, script.characterBibles)}
        onChangeScript={handleScriptChange}
        themeConfig={themeConfig}
      />

      {/* Focus Sprint Modals */}
      <FocusGoalModal
        isOpen={isFocusGoalModalOpen}
        onClose={() => setIsFocusGoalModalOpen(false)}
        onStartFocus={handleStartFocusSprint}
        defaultMins={focusTargetMins}
        defaultWords={focusTargetWords}
        themeConfig={themeConfig}
      />

      <FocusSummaryModal
        isOpen={isFocusSummaryOpen}
        onClose={() => {
          setIsFocusSummaryOpen(false);
          setIsFocusMode(false);
        }}
        targetMins={focusTargetMins}
        targetWords={focusTargetWords}
        netWords={Math.max(0, calculatePageEstimate(script.elements).totalWords - focusInitialWordCount)}
        elapsedSeconds={focusElapsedSeconds}
        goalHitTimeSeconds={focusGoalHitTimeSeconds}
        scriptTitle={script.title}
        themeConfig={themeConfig}
      />

      <PrintPreviewModal themeConfig={themeConfig} />
      <OfflineIndicator themeConfig={themeConfig} />
      <PWAUpdateBanner />
      <LaunchFileConfirmModal
        fileName={pendingLaunchFile?.file.name || null}
        onSaveAndOpen={async () => {
          const target = pendingLaunchFile;
          if (!target) return;
          setPendingLaunchFile(null);
          await handleSaveProject();
          await openFileWithHandle(target.handle, target.file);
        }}
        onDiscardAndOpen={async () => {
          const target = pendingLaunchFile;
          if (!target) return;
          setPendingLaunchFile(null);
          await openFileWithHandle(target.handle, target.file);
        }}
        onCancel={() => setPendingLaunchFile(null)}
      />
      <SaveFileFallbackModal
        isOpen={!!pendingSaveFallback}
        defaultFileName={pendingSaveFallback?.defaultFileName || 'screenplay.screenplay'}
        isIframeBlocked={!!pendingSaveFallback?.isIframeBlocked}
        onConfirm={(chosenFileName) => {
          const target = pendingSaveFallback;
          setPendingSaveFallback(null);
          if (target) {
            triggerFallbackDownload(target.doc, chosenFileName);
          }
        }}
        onCancel={() => setPendingSaveFallback(null)}
        themeConfig={themeConfig}
      />
    </div>
  );
}
