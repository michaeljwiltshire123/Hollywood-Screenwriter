import React, { useRef, useEffect, useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { ScreenplayDocument, ScreenplayElement, ElementType, CursorPosition } from '../types';
import { getPredictiveNextElement, getNextElementTypeOnTab, getElementStyles, extractCharacters } from '../lib/screenplayUtils';
import { getElementTypeFromKeyboardEvent } from '../lib/screenplayShortcuts';
import { extractScriptLocations, getSluglineSuggestions, getGhostText } from '../lib/sluglinePredictor';
import { SluglineAutocomplete } from './SluglineAutocomplete';
import { CharacterAutocomplete } from './CharacterAutocomplete';
import { Plus, Trash2, Tag, MoveUp, MoveDown, User, StickyNote, Volume2, Shirt, Sparkles, X, FileText, Palette } from 'lucide-react';
import { findSpeakingCharacterForDialogue, getCharacterHighlightColor } from '../lib/actorHighlighting';
import { getHandDrawnHighlighterStyle } from '../lib/handDrawnHighlighter';
import { AppThemeConfig } from '../lib/themePresets';
import { getModalTheme } from '../lib/modalTheme';

interface ScreenplayEditorProps {
  script: ScreenplayDocument;
  onChangeScript: (updatedScript: ScreenplayDocument) => void;
  activeElementId: string | null;
  setActiveElementId: (id: string | null) => void;
  activeType: ElementType;
  setActiveType: (type: ElementType) => void;
  cursorPos: CursorPosition | null;
  setCursorPos: (pos: CursorPosition | null) => void;
  onJumpRef?: (fn: (index: number) => void) => void;
  editorFont?: 'Courier Prime' | 'Courier New';
  themeConfig?: AppThemeConfig;
}

export const ScreenplayEditor: React.FC<ScreenplayEditorProps> = ({
  script,
  onChangeScript,
  activeElementId,
  setActiveElementId,
  activeType,
  setActiveType,
  cursorPos,
  setCursorPos,
  onJumpRef,
  editorFont = 'Courier Prime',
  themeConfig,
}) => {
  const elementRefs = useRef<{ [id: string]: HTMLDivElement | null }>({});
  const mainRef = useRef<HTMLElement | null>(null);
  const isComposingRef = useRef(false);
  const elements = script?.elements || [];
  const mt = getModalTheme(themeConfig);

  /**
   * Scroll Offset / Scroll Margin Engine (Typewriter Scroll Buffer)
   * Prevents cursor from hitting bottom/top window edge and reserves 220px clearance
   * for dropdown helpers and context.
   */
  const ensureScrollOffset = useCallback((elementId: string) => {
    if (!elementId || !mainRef.current) return;
    const targetDom = elementRefs.current[elementId];
    const container = mainRef.current;
    if (!targetDom || !container) return;

    requestAnimationFrame(() => {
      const targetRect = targetDom.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();

      const bottomBuffer = 220; // 220px bottom scroll offset margin
      const topBuffer = 100;    // 100px top scroll offset margin

      if (targetRect.bottom > containerRect.bottom - bottomBuffer) {
        const scrollDelta = targetRect.bottom - (containerRect.bottom - bottomBuffer);
        container.scrollBy({ top: scrollDelta, behavior: 'smooth' });
      } else if (targetRect.top < containerRect.top + topBuffer) {
        const scrollDelta = targetRect.top - (containerRect.top + topBuffer);
        container.scrollBy({ top: scrollDelta, behavior: 'smooth' });
      }
    });
  }, []);

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    selectedText: string;
    elementId: string;
  } | null>(null);

  // Close context menu on outside click
  useEffect(() => {
    const handleClickOutside = () => setContextMenu(null);
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, []);

const DEFAULT_CHARACTERS = ['CHARACTER 1', 'SARAH', 'JOHN', 'MARY', 'ALEX'];

  const allCharacterNames = useMemo(() => {
    const extracted = extractCharacters(elements, script.characterBibles).map((c) => c.name);
    if (extracted.length > 0) return extracted;
    return DEFAULT_CHARACTERS;
  }, [elements, script.characterBibles]);

  // Slugline Autocomplete & Smart Compose Ghost Text States
  const [sluglineSelectedIndex, setSluglineSelectedIndex] = useState<number>(0);
  const [isSluglineMenuDismissed, setIsSluglineMenuDismissed] = useState<boolean>(false);

  // Character Autocomplete States
  const [characterSelectedIndex, setCharacterSelectedIndex] = useState<number>(0);
  const [isCharacterMenuDismissed, setIsCharacterMenuDismissed] = useState<boolean>(false);

  const scriptLocations = useMemo(() => {
    return extractScriptLocations(elements);
  }, [elements]);

  // Jump to specific element by index
  const jumpToElement = useCallback((index: number) => {
    const elem = elements[index];
    if (elem) {
      setActiveElementId(elem.id);
      setActiveType(elem.type);
      const targetDom = elementRefs.current[elem.id];
      if (targetDom) {
        ensureScrollOffset(elem.id);
        targetDom.focus();
      }
    }
  }, [elements, setActiveElementId, setActiveType, ensureScrollOffset]);

  // Keep active element comfortably centered within scroll offset margin
  useEffect(() => {
    if (activeElementId) {
      ensureScrollOffset(activeElementId);
    }
  }, [activeElementId, cursorPos?.elementId, ensureScrollOffset]);

  useEffect(() => {
    if (onJumpRef) {
      onJumpRef(jumpToElement);
    }
  }, [onJumpRef, jumpToElement]);

  /**
   * MATH GUARDS: Restore caret selection offset cleanly
   */
  useLayoutEffect(() => {
    if (!cursorPos || !cursorPos.elementId) return;
    const domNode = elementRefs.current[cursorPos.elementId];
    if (!domNode) return;

    try {
      const selection = window.getSelection();
      if (!selection) return;

      let targetNode: Node = domNode;
      if (domNode.firstChild) {
        targetNode = domNode.firstChild;
      }

      const maxLen = targetNode.textContent ? targetNode.textContent.length : 0;
      const safeOffset = Math.min(Math.max(0, cursorPos.offset), maxLen);

      const range = document.createRange();
      range.setStart(targetNode, safeOffset);
      range.collapse(true);

      selection.removeAllRanges();
      selection.addRange(range);
    } catch (e) {
      // Math guard fallback
    }
  }, [cursorPos, script.elements]);

  /**
   * Helper to get current caret character offset inside contenteditable
   */
  const getCaretOffset = (element: HTMLElement): number => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return 0;
    const range = selection.getRangeAt(0);
    const preCaretRange = range.cloneRange();
    preCaretRange.selectNodeContents(element);
    preCaretRange.setEnd(range.endContainer, range.endOffset);
    return preCaretRange.toString().length;
  };

  /**
   * Content change handler per element
   */
  const handleContentChange = (id: string, newText: string, customOffset?: number) => {
    const dom = elementRefs.current[id];
    const offset = customOffset !== undefined ? customOffset : (dom ? getCaretOffset(dom) : newText.length);

    const updatedElements = script.elements.map((e) => {
      if (e.id === id) {
        return { ...e, content: newText };
      }
      return e;
    });

    setCursorPos({ elementId: id, offset });
    onChangeScript({
      ...script,
      elements: updatedElements,
      updatedAt: new Date().toISOString(),
    });
  };

  /**
   * Element Type change handler
   */
  const handleTypeChange = (id: string, newType: ElementType) => {
    const updatedElements = script.elements.map((e) => {
      if (e.id === id) {
        return { ...e, type: newType };
      }
      return e;
    });

    setActiveType(newType);
    onChangeScript({
      ...script,
      elements: updatedElements,
      updatedAt: new Date().toISOString(),
    });
  };

  /**
   * Add a new element
   */
  const handleAddElementAfter = (targetId: string, preferredType?: ElementType) => {
    const index = script.elements.findIndex((e) => e.id === targetId);
    if (index === -1) return;

    const currentElem = script.elements[index];
    const nextType = preferredType || getPredictiveNextElement(currentElem.type, currentElem.content);
    const newId = `elem-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    const newElem: ScreenplayElement = {
      id: newId,
      type: nextType,
      content: '',
      sceneNumber: nextType === 'SCENE HEADING' ? `${script.elements.filter((e) => e.type === 'SCENE HEADING').length + 1}` : undefined,
    };

    const newElements = [...script.elements];
    newElements.splice(index + 1, 0, newElem);

    setActiveElementId(newId);
    setActiveType(nextType);
    setCursorPos({ elementId: newId, offset: 0 });

    onChangeScript({
      ...script,
      elements: newElements,
      updatedAt: new Date().toISOString(),
    });
  };

  /**
   * Delete element
   */
  const handleDeleteElement = (id: string) => {
    if (script.elements.length <= 1) return; // Keep at least 1 element
    const index = script.elements.findIndex((e) => e.id === id);
    if (index === -1) return;

    const prevElem = script.elements[index - 1] || script.elements[index + 1];
    const newElements = script.elements.filter((e) => e.id !== id);

    if (prevElem) {
      setActiveElementId(prevElem.id);
      setActiveType(prevElem.type);
      setCursorPos({ elementId: prevElem.id, offset: prevElem.content.length });
    }

    onChangeScript({
      ...script,
      elements: newElements,
      updatedAt: new Date().toISOString(),
    });
  };

  /**
   * Keydown Handler: Predictive Flow Engine & Math Guards
   */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, elem: ScreenplayElement, idx: number) => {
    const dom = elementRefs.current[elem.id];
    if (!dom) return;

    const offset = getCaretOffset(dom);
    const textLen = elem.content.length;

    // Format selection shortcuts: Shift + Alt + [Letter] (menu safe) and Alt + 1..8
    if (e.altKey && e.key !== 'Tab') {
      const targetType = getElementTypeFromKeyboardEvent(e);
      if (targetType) {
        e.preventDefault();
        setIsCharacterMenuDismissed(true);
        setIsSluglineMenuDismissed(true);
        setCharacterSelectedIndex(0);
        setSluglineSelectedIndex(0);
        handleTypeChange(elem.id, targetType);
        setCursorPos({ elementId: elem.id, offset });
        return;
      }
    }

    // TAB / SHIFT+TAB / ALT+TAB: Strictly cycle element format (never select dropdown options)
    if (e.key === 'Tab') {
      e.preventDefault();
      // Immediately dismiss autocomplete popups so suggestions don't linger on newly formatted elements
      setIsCharacterMenuDismissed(true);
      setIsSluglineMenuDismissed(true);
      setCharacterSelectedIndex(0);
      setSluglineSelectedIndex(0);

      const isReverse = e.shiftKey || e.altKey;
      const nextType = getNextElementTypeOnTab(elem.type, isReverse);
      handleTypeChange(elem.id, nextType);
      setCursorPos({ elementId: elem.id, offset });
      return;
    }

    // CHARACTER INTERCEPTIONS (Dropdown Autocomplete Highlight & Selection)
    if (elem.type === 'CHARACTER') {
      const charQuery = (elem.content || '').trim().toUpperCase();
      const availableChars = allCharacterNames.length > 0 ? allCharacterNames : DEFAULT_CHARACTERS;
      const matchingChars = availableChars
        .filter((name) => !charQuery || name.toUpperCase().includes(charQuery))
        .slice(0, 6);

      if (matchingChars.length > 0 && !isCharacterMenuDismissed) {
        // ARROW DOWN: Highlight next item in popup dropdown (do NOT touch script text)
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setCharacterSelectedIndex((prev) => (prev + 1) % matchingChars.length);
          return;
        }

        // ARROW UP: Highlight previous item in popup dropdown (do NOT touch script text)
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setCharacterSelectedIndex((prev) => (prev - 1 + matchingChars.length) % matchingChars.length);
          return;
        }

        // ENTER: Insert highlighted name into script and transition to DIALOGUE
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          const safeIdx = Math.min(characterSelectedIndex, Math.max(0, matchingChars.length - 1));
          const selected = matchingChars[safeIdx] || matchingChars[0];
          if (selected) {
            const dom = elementRefs.current[elem.id];
            if (dom) dom.textContent = selected;
            handleContentChange(elem.id, selected, selected.length);
          }
          setIsCharacterMenuDismissed(true);
          handleAddElementAfter(elem.id, 'DIALOGUE');
          return;
        }

        // ESCAPE: Dismiss dropdown
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsCharacterMenuDismissed(true);
          return;
        }
      }
    }

    // SCENE HEADING INTERCEPTIONS (Ghost Text & Dropdown Autocomplete Navigation)
    if (elem.type === 'SCENE HEADING') {
      const currentGhost = getGhostText(elem.content || '');
      const currentSuggestions = getSluglineSuggestions(elem.content || '', scriptLocations);

      if (currentSuggestions.length > 0 && !isSluglineMenuDismissed) {
        // ARROW DOWN: Highlight next suggestion in popup dropdown (do NOT touch script text)
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSluglineSelectedIndex((prev) => (prev + 1) % currentSuggestions.length);
          return;
        }

        // ARROW UP: Highlight previous suggestion in popup dropdown (do NOT touch script text)
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSluglineSelectedIndex((prev) => (prev - 1 + currentSuggestions.length) % currentSuggestions.length);
          return;
        }

        // ENTER: Insert highlighted suggestion into script
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          const safeIdx = Math.min(sluglineSelectedIndex, Math.max(0, currentSuggestions.length - 1));
          const selected = currentSuggestions[safeIdx] || currentSuggestions[0];
          if (selected) {
            const dom = elementRefs.current[elem.id];
            if (dom) dom.textContent = selected.completionText;
            handleContentChange(elem.id, selected.completionText, selected.completionText.length);
            if (selected.category === 'TIME') {
              setIsSluglineMenuDismissed(true);
              handleAddElementAfter(elem.id, 'ACTION');
            } else {
              setSluglineSelectedIndex(0);
            }
          }
          return;
        }

        // ESCAPE: Dismiss dropdown
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsSluglineMenuDismissed(true);
          return;
        }
      } else if (e.key === 'ArrowRight' && offset >= textLen && currentGhost) {
        const resolveAcceptanceText = (ghost: string, current: string): string => {
          if (!current || current.trim() === '') {
            return 'INT. ';
          }
          if (ghost === 'NT. LOCATION - DAY') return 'NT. ';
          if (ghost === 'T. LOCATION - DAY') return 'T. ';
          if (ghost === '. LOCATION - DAY') return '. ';
          if (ghost === ' LOCATION - DAY') return ' ';
          if (ghost === 'XT. LOCATION - DAY') return 'XT. ';
          if (ghost === 'LOCATION - DAY') return '';
          return ghost;
        };

        const toInsert = resolveAcceptanceText(currentGhost, elem.content || '');
        if (toInsert) {
          e.preventDefault();
          const newContent = elem.content + toInsert;
          const dom = elementRefs.current[elem.id];
          if (dom) dom.textContent = newContent;
          handleContentChange(elem.id, newContent, newContent.length);
          return;
        }
      }
    }

    // ENTER: Predictive Next Element / Split Line
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();

      // Case 1: Empty element -> revert to ACTION or cycle back
      if (elem.content.trim() === '') {
        if (elem.type !== 'ACTION') {
          handleTypeChange(elem.id, 'ACTION');
          setCursorPos({ elementId: elem.id, offset: 0 });
        } else {
          handleAddElementAfter(elem.id, 'ACTION');
        }
        return;
      }

      // Case 2: Cursor at end of element -> Predictive Next Element
      if (offset >= textLen) {
        const nextType = getPredictiveNextElement(elem.type, elem.content);
        handleAddElementAfter(elem.id, nextType);
        return;
      }

      // Case 3: Cursor in middle of text -> Split element into two
      const leftText = elem.content.substring(0, offset);
      const rightText = elem.content.substring(offset);

      const nextType = getPredictiveNextElement(elem.type, leftText);
      const newId = `elem-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

      const newElem: ScreenplayElement = {
        id: newId,
        type: nextType,
        content: rightText,
      };

      const newElements = [...script.elements];
      newElements[idx] = { ...elem, content: leftText };
      newElements.splice(idx + 1, 0, newElem);

      setActiveElementId(newId);
      setActiveType(nextType);
      setCursorPos({ elementId: newId, offset: 0 });

      onChangeScript({
        ...script,
        elements: newElements,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    // BACKSPACE at position 0: Merge into preceding element
    if (e.key === 'Backspace' && offset === 0) {
      if (idx > 0) {
        e.preventDefault();
        const prevElem = script.elements[idx - 1];
        const joinOffset = prevElem.content.length;
        const mergedContent = prevElem.content + elem.content;

        const newElements = [...script.elements];
        newElements[idx - 1] = { ...prevElem, content: mergedContent };
        newElements.splice(idx, 1);

        setActiveElementId(prevElem.id);
        setActiveType(prevElem.type);
        setCursorPos({ elementId: prevElem.id, offset: joinOffset });

        onChangeScript({
          ...script,
          elements: newElements,
          updatedAt: new Date().toISOString(),
        });
      }
      return;
    }

    // ARROW UP / DOWN Navigation
    if (e.key === 'ArrowUp' && offset === 0 && idx > 0) {
      e.preventDefault();
      const prevElem = script.elements[idx - 1];
      setActiveElementId(prevElem.id);
      setActiveType(prevElem.type);
      setCursorPos({ elementId: prevElem.id, offset: prevElem.content.length });
      return;
    }

    if (e.key === 'ArrowDown' && offset >= textLen && idx < script.elements.length - 1) {
      e.preventDefault();
      const nextElem = script.elements[idx + 1];
      setActiveElementId(nextElem.id);
      setActiveType(nextElem.type);
      setCursorPos({ elementId: nextElem.id, offset: 0 });
      return;
    }
  };

  const handleContextMenu = (e: React.MouseEvent, elem: ScreenplayElement) => {
    e.preventDefault();
    const selection = window.getSelection();
    const selectedText = selection ? selection.toString().trim() : '';
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      selectedText,
      elementId: elem.id,
    });
  };

  const handleToggleActorHighlight = () => {
    const nextState = !script.isActorHighlightingActive;
    onChangeScript({
      ...script,
      isActorHighlightingActive: nextState,
      updatedAt: new Date().toISOString(),
    });
    setContextMenu(null);
  };

  const handleAddWriterNote = () => {
    if (!contextMenu) return;
    const { elementId, selectedText } = contextMenu;
    const idx = elements.findIndex((e) => e.id === elementId);
    if (idx === -1) return;

    const noteId = `elem-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const newNoteElem: ScreenplayElement = {
      id: noteId,
      type: 'NOTE',
      content: `[Writer Note]: ${selectedText}`,
    };

    const newElements = [...elements];
    newElements.splice(idx + 1, 0, newNoteElem);

    const existingNotes = script.productionNotes || '';
    const updatedProdNotes = existingNotes
      ? `${existingNotes}\n• ${selectedText}`
      : `• ${selectedText}`;

    onChangeScript({
      ...script,
      elements: newElements,
      productionNotes: updatedProdNotes,
      updatedAt: new Date().toISOString(),
    });
    setContextMenu(null);
  };

  const handleTagProp = () => {
    if (!contextMenu) return;
    const { elementId, selectedText } = contextMenu;
    const idx = elements.findIndex((e) => e.id === elementId);
    if (idx === -1) return;

    let sceneStart = idx;
    while (sceneStart > 0 && elements[sceneStart].type !== 'SCENE HEADING') {
      sceneStart--;
    }
    const sceneHeadingElem = elements[sceneStart];
    const sceneHeadingId = sceneHeadingElem.id;

    const existingShots = [...(script.shots || [])];
    const matchingCount = existingShots.filter((s) => s.sceneHeadingId === sceneHeadingId).length;
    const suffix = String.fromCharCode(65 + Math.min(25, matchingCount));
    existingShots.push({
      id: `shot-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      sceneHeadingId,
      shotNumber: `${sceneHeadingElem.sceneNumber || '1'}${suffix}`,
      shotType: 'MEDIUM',
      angle: 'Eye Level',
      lens: '50mm',
      equipment: selectedText,
      estimatedTimeMin: 30,
    });

    const existingNotes = script.productionNotes || '';
    const updatedProdNotes = existingNotes
      ? `${existingNotes}\n• [Prop]: ${selectedText}`
      : `• [Prop]: ${selectedText}`;

    onChangeScript({
      ...script,
      shots: existingShots,
      productionNotes: updatedProdNotes,
      updatedAt: new Date().toISOString(),
    });
    setContextMenu(null);
  };

  const handleTagWardrobe = () => {
    if (!contextMenu) return;
    const { elementId, selectedText } = contextMenu;
    const idx = elements.findIndex((e) => e.id === elementId);
    if (idx === -1) return;

    let sceneStart = idx;
    while (sceneStart > 0 && elements[sceneStart].type !== 'SCENE HEADING') {
      sceneStart--;
    }
    let sceneEnd = idx;
    while (sceneEnd < elements.length - 1 && elements[sceneEnd + 1].type !== 'SCENE HEADING') {
      sceneEnd++;
    }

    let firstCharName = '';
    for (let i = sceneStart; i <= sceneEnd; i++) {
      if (elements[i].type === 'CHARACTER') {
        firstCharName = elements[i].content
          .replace(/\s*\(.*?\)/g, '')
          .replace(/DUAL/gi, '')
          .trim()
          .toUpperCase();
        if (firstCharName) break;
      }
    }

    const bibles = { ...(script.characterBibles || {}) };
    const targetChar = firstCharName || Object.keys(bibles)[0] || 'CHARACTER';

    bibles[targetChar] = {
      ...(bibles[targetChar] || { age: '', appearance: '', attitude: '', coreMotivation: '' }),
      appearance: bibles[targetChar]?.appearance
        ? `${bibles[targetChar].appearance}, ${selectedText}`
        : selectedText,
    };

    const existingNotes = script.productionNotes || '';
    const updatedProdNotes = existingNotes
      ? `${existingNotes}\n• [Wardrobe - ${targetChar}]: ${selectedText}`
      : `• [Wardrobe - ${targetChar}]: ${selectedText}`;

    onChangeScript({
      ...script,
      characterBibles: bibles,
      productionNotes: updatedProdNotes,
      updatedAt: new Date().toISOString(),
    });
    setContextMenu(null);
  };

  const handleReadScene = () => {
    if (!contextMenu) return;
    const { elementId } = contextMenu;
    const idx = elements.findIndex((e) => e.id === elementId);
    if (idx === -1) return;

    let sceneStart = idx;
    while (sceneStart > 0 && elements[sceneStart].type !== 'SCENE HEADING') {
      sceneStart--;
    }

    let sceneEnd = idx;
    while (sceneEnd < elements.length - 1 && elements[sceneEnd + 1].type !== 'SCENE HEADING') {
      sceneEnd++;
    }

    const sceneElements = elements.slice(sceneStart, sceneEnd + 1);
    const speechText = sceneElements.map((e) => e.content).join('. ');

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(speechText);
      utterance.rate = 0.95;
      window.speechSynthesis.speak(utterance);
    }
    setContextMenu(null);
  };

  const handleAlternateDialogue = () => {
    if (!contextMenu) return;
    const { elementId, selectedText } = contextMenu;
    const updatedElements = elements.map((e) => {
      if (e.id === elementId) {
        return {
          ...e,
          meta: {
            ...(e.meta || {}),
            alternateVersion: selectedText,
          },
        };
      }
      return e;
    });

    onChangeScript({
      ...script,
      elements: updatedElements,
      updatedAt: new Date().toISOString(),
    });
    setContextMenu(null);
  };

  /**
   * Group elements into pages (~54 lines/page)
   */
  let accumulatedLines = 0;
  const pageDividers: { [index: number]: number } = {};
  let currentPage = 1;

  elements.forEach((e, idx) => {
    const rawLines = Math.max(1, Math.ceil((e.content || '').length / 55));
    accumulatedLines += rawLines + (e.type === 'SCENE HEADING' ? 2 : 1);

    if (accumulatedLines >= 54) {
      currentPage += 1;
      pageDividers[idx] = currentPage;
      accumulatedLines = 0;
    }
  });

  const fontStyleValue = editorFont === 'Courier New'
    ? "'Courier New', Courier, monospace"
    : "'Courier Prime', 'Courier New', monospace";

  return (
    <main
      ref={mainRef}
      className="flex-1 overflow-y-auto py-8 pb-[60vh] px-2 sm:px-6 min-h-[calc(100vh-7rem)] select-text scroll-pb-64 scroll-pt-28 transition-colors"
      style={{
        backgroundColor: themeConfig?.workspaceBackdrop || '#030712',
      }}
    >
      <div className="max-w-[850px] mx-auto space-y-8">
        {/* Title Page Paper Card */}
        <div
          className="shadow-2xl rounded-sm border p-8 sm:p-16 text-[12pt] min-h-[500px] flex flex-col justify-between select-text relative transition-colors"
          style={{
            fontFamily: fontStyleValue,
            backgroundColor: themeConfig?.scriptPaper || '#FFFFFF',
            color: themeConfig?.scriptText || themeConfig?.primaryText || '#000000',
            borderColor: themeConfig?.borders || '#E4D3B9',
          }}
        >
          <div className="text-center my-auto space-y-6">
            <h1
              className="text-2xl sm:text-3xl font-bold uppercase tracking-widest"
              style={{ color: themeConfig?.scriptText || themeConfig?.primaryText || '#000000' }}
            >
              {script.titlePage.title || script.title}
            </h1>

            <div className="text-xs space-y-1" style={{ opacity: 0.85 }}>
              <p className="italic">{script.titlePage.credit}</p>
              <p className="font-bold uppercase text-sm">{script.titlePage.author}</p>
              {script.titlePage.source && <p className="mt-2" style={{ opacity: 0.7 }}>{script.titlePage.source}</p>}
            </div>
          </div>

          <div
            className="flex justify-between items-end text-xs pt-12 border-t"
            style={{ borderColor: themeConfig?.borders || '#E4D3B9', opacity: 0.85 }}
          >
            <div className="whitespace-pre-line text-left">{script.titlePage.contact}</div>
            <div className="text-right">
              <p className="font-bold">{script.titlePage.date}</p>
              <p style={{ opacity: 0.7 }}>{script.titlePage.draftColor || 'White Draft'}</p>
            </div>
          </div>
        </div>

        {/* Page 1 Header & Script Title Banner */}
        <div
          className="flex items-center justify-between text-xs font-mono px-2 border-b pb-2"
          style={{
            color: themeConfig?.primaryText || '#433422',
            borderColor: themeConfig?.borders || '#E4D3B9',
          }}
        >
          <div
            className="flex items-center gap-2 font-bold uppercase tracking-widest text-[11px] sm:text-xs"
            style={{ color: themeConfig?.accentText || '#8C6239' }}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: themeConfig?.accentText || '#8C6239' }} />
            <span className="truncate max-w-[300px] sm:max-w-[500px]">
              {script.titlePage.title || script.title || 'UNTITLED SCREENPLAY'}
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px] opacity-80">
            <span className="hidden sm:inline italic">By {script.titlePage.author || script.author || 'Author'}</span>
            <span className="font-bold">PAGE 1.</span>
          </div>
        </div>

        {/* Main Screenplay Page Paper Canvas */}
        <div
          className="shadow-2xl rounded-sm border p-6 sm:p-12 min-h-[1100px] text-[12pt] leading-relaxed relative transition-colors"
          style={{
            fontFamily: fontStyleValue,
            backgroundColor: themeConfig?.scriptPaper || '#FFFFFF',
            color: themeConfig?.scriptText || themeConfig?.primaryText || '#000000',
            borderColor: themeConfig?.borders || '#E4D3B9',
          }}
        >
          {script.elements.map((elem, idx) => {
            const isSelected = activeElementId === elem.id;
            const styles = getElementStyles(elem.type);
            const pageNum = pageDividers[idx];

            // Character autocomplete suggestions if CHARACTER type is active and selected
            const isCharActive = isSelected && elem.type === 'CHARACTER';
            const charQuery = (elem.content || '').trim().toUpperCase();
            const matchingChars = isCharActive
              ? allCharacterNames.filter((name) => {
                  if (!charQuery) return true;
                  const uName = name.toUpperCase();
                  return uName.includes(charQuery) || charQuery.includes(uName);
                }).slice(0, 15)
              : [];

            // Slugline autocomplete suggestions & Smart Compose Ghost Text
            const isSlugline = elem.type === 'SCENE HEADING';
            const isSluglineActive = isSelected && isSlugline;
            const sluglineSuggestions = isSluglineActive
              ? getSluglineSuggestions(elem.content || '', scriptLocations)
              : [];
            const ghostText = isSlugline ? getGhostText(elem.content || '') : null;
            const isBlank = !elem.content || elem.content.trim() === '';
            const shouldShowGhost = isSlugline && (isBlank ? !isSelected : isSelected) && !!ghostText;

            // Actor dialogue highlight calculation
            const isDialogue = elem.type === 'DIALOGUE';
            let dialogueHighlightColor: string | null = null;
            if (isDialogue && script.isActorHighlightingActive) {
              const speaker = findSpeakingCharacterForDialogue(elements, idx);
              if (speaker) {
                dialogueHighlightColor = getCharacterHighlightColor(
                  speaker,
                  script.characterBibles,
                  allCharacterNames
                );
              }
            }

            return (
              <React.Fragment key={elem.id}>
                {pageNum && (
                  <div
                    className="my-10 pt-8 border-t-2 border-dashed flex justify-between items-center text-xs font-mono select-none"
                    style={{
                      borderColor: themeConfig?.borders || '#CBD5E1',
                      color: themeConfig?.scriptText || themeConfig?.primaryText || '#433422',
                    }}
                  >
                    <span className="uppercase text-[10px] font-bold tracking-wider opacity-75">
                      PAGE BREAK ({script.title} • {script.draftStatus})
                    </span>
                    <span className="font-bold">{pageNum}.</span>
                  </div>
                )}

                <div
                  onContextMenu={(e) => handleContextMenu(e, elem)}
                  className={`relative group transition-colors rounded px-2 py-1 ${
                    isSelected
                      ? 'border-l-4 shadow-2xs'
                      : themeConfig?.isPaperDark
                      ? 'hover:bg-white/5'
                      : 'hover:bg-black/5'
                  }`}
                  style={
                    isSelected
                      ? {
                          borderLeftColor: themeConfig?.accentButtons || '#8C6239',
                          backgroundColor: themeConfig?.isPaperDark
                            ? 'rgba(255, 255, 255, 0.08)'
                            : 'rgba(0, 0, 0, 0.04)',
                        }
                      : undefined
                  }
                >
                  {/* Floating Element Control Tag on Hover/Focus */}
                  <div className="absolute -left-28 top-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity hidden lg:flex items-center gap-1 select-none z-10">
                    <span
                      className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shadow-xs font-mono border"
                      style={{ ...mt.cardStyle, color: mt.theme.accentText }}
                    >
                      {elem.type}
                    </span>
                    <button
                      onClick={() => handleDeleteElement(elem.id)}
                      className="p-1 border hover:bg-rose-600 hover:text-white rounded transition cursor-pointer"
                      style={mt.secondaryBtnStyle}
                      title="Delete element"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Scene Number Indicator */}
                  {elem.type === 'SCENE HEADING' && elem.sceneNumber && (
                    <span className="absolute left-[-2.5rem] top-2 font-bold text-slate-400 text-xs select-none font-mono">
                      #{elem.sceneNumber}
                    </span>
                  )}

                  {/* ContentEditable & Predictive Overlay Container */}
                  <div className={`relative ${isSlugline ? 'my-5' : ''}`}>
                    {/* Hand-drawn line-by-line dialogue highlighter underlay */}
                    {dialogueHighlightColor && elem.content && (
                      <div
                        className={`absolute top-0 left-0 w-full pointer-events-none select-none whitespace-pre-wrap break-words z-0 ${
                          isSlugline ? styles.containerClass.replace(/\bmy-5\b/, 'my-0') : styles.containerClass
                        }`}
                        style={{
                          textTransform: styles.textTransform,
                          fontFamily: fontStyleValue,
                        }}
                        aria-hidden="true"
                      >
                        <span style={getHandDrawnHighlighterStyle(dialogueHighlightColor)}>
                          <span className="opacity-0 select-none text-transparent">
                            {elem.content}
                          </span>
                        </span>
                      </div>
                    )}

                    <div
                      ref={(el) => (elementRefs.current[elem.id] = el)}
                      contentEditable
                      suppressContentEditableWarning
                      onFocus={() => {
                        setActiveElementId(elem.id);
                        setActiveType(elem.type);
                        setIsSluglineMenuDismissed(false);
                        setIsCharacterMenuDismissed(false);
                        setSluglineSelectedIndex(0);
                        setCharacterSelectedIndex(0);
                      }}
                      onInput={(e) => {
                        setIsSluglineMenuDismissed(false);
                        setIsCharacterMenuDismissed(false);
                        setSluglineSelectedIndex(0);
                        setCharacterSelectedIndex(0);
                        handleContentChange(elem.id, e.currentTarget.textContent || '');
                      }}
                      onKeyDown={(e) => handleKeyDown(e, elem, idx)}
                      className={`relative z-10 outline-none whitespace-pre-wrap break-words ${
                        isSlugline ? styles.containerClass.replace(/\bmy-5\b/, 'my-0') : styles.containerClass
                      }`}
                      style={{
                        textTransform: styles.textTransform,
                        fontFamily: fontStyleValue,
                        backgroundColor: 'transparent',
                        color: dialogueHighlightColor ? '#000000' : undefined,
                      }}
                      data-placeholder={isSlugline ? undefined : styles.placeholder}
                    >
                      {elem.content}
                    </div>

                    {/* Smart Compose Inline Ghost Text (e.g. "INT. LOCATION - DAY" or " - DAY") */}
                    {shouldShowGhost && ghostText && (
                      <div
                        className={`absolute top-0 left-0 w-full h-full pointer-events-none select-none whitespace-pre-wrap break-words ${styles.containerClass.replace(/\bmy-5\b/, 'my-0')}`}
                        style={{ fontFamily: fontStyleValue, textTransform: styles.textTransform }}
                        aria-hidden="true"
                      >
                        <span className="opacity-0 select-none text-transparent">{elem.content || ''}</span>
                        <span className="text-slate-400 font-bold opacity-60">
                          {ghostText}
                        </span>
                        {isSelected && (
                          <span className="ml-2 inline-flex items-center gap-0.5 text-[9px] font-sans font-medium text-slate-400 opacity-60 select-none align-middle">
                            <span>→</span>
                          </span>
                        )}
                      </div>
                    )}

                    {/* Slick Slugline Autocomplete Dropdown */}
                    {isSluglineActive && !isSluglineMenuDismissed && sluglineSuggestions.length > 0 && (
                      <div className="absolute left-0 top-full z-30">
                        <SluglineAutocomplete
                          suggestions={sluglineSuggestions}
                          selectedIndex={sluglineSelectedIndex}
                          onSelect={(suggestion) => {
                            const dom = elementRefs.current[elem.id];
                            if (dom) {
                              dom.textContent = suggestion.completionText;
                              dom.focus();
                            }
                            handleContentChange(elem.id, suggestion.completionText, suggestion.completionText.length);
                            setActiveElementId(elem.id);
                            if (suggestion.category === 'TIME') {
                              setIsSluglineMenuDismissed(true);
                            }
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Alternate Version Badge */}
                  {elem.meta?.alternateVersion && (
                    <div className="mt-1 text-[10px] font-mono text-amber-800 bg-amber-100 border border-amber-300 rounded px-2 py-0.5 inline-flex items-center gap-1 shadow-2xs select-none">
                      <Sparkles className="w-3 h-3 text-amber-600 shrink-0" />
                      <span>Alt: "{elem.meta.alternateVersion}"</span>
                    </div>
                  )}

                  {/* Minimalist Character Autocomplete Dropdown (Light Mode) */}
                  {isCharActive && !isCharacterMenuDismissed && matchingChars.length > 0 && (
                    <CharacterAutocomplete
                      characters={matchingChars}
                      selectedIndex={Math.min(characterSelectedIndex, Math.max(0, matchingChars.length - 1))}
                      onSelect={(cName) => {
                        const dom = elementRefs.current[elem.id];
                        if (dom) {
                          dom.textContent = cName;
                          dom.focus();
                        }
                        handleContentChange(elem.id, cName, cName.length);
                        setIsCharacterMenuDismissed(true);
                        setActiveElementId(elem.id);
                      }}
                    />
                  )}
                </div>
              </React.Fragment>
            );
          })}

          {/* Quick Add Bottom Button */}
          <div
            className="mt-8 pt-4 border-t flex justify-center"
            style={{ borderColor: themeConfig?.borders || '#E4D3B9' }}
          >
            <button
              onClick={() => handleAddElementAfter(elements[elements.length - 1]?.id || '')}
              className="px-4 py-2 border font-mono text-xs rounded-full flex items-center gap-1.5 transition cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: themeConfig?.sceneCards || '#F4ECE0',
                borderColor: themeConfig?.borders || '#E4D3B9',
                color: themeConfig?.primaryText || '#433422',
              }}
            >
              <Plus className="w-4 h-4" style={{ color: themeConfig?.accentText || '#8C6239' }} />
              <span>Add Element (Enter)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Custom Pro Context Menu Overlay */}
      {contextMenu && (
        <div
          style={{ ...mt.windowStyle, top: contextMenu.y, left: contextMenu.x }}
          className="fixed z-50 w-56 backdrop-blur-md border rounded-xl shadow-2xl py-1.5 font-mono text-xs animate-in fade-in zoom-in-95 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1 border-b text-[9px] uppercase tracking-wider font-bold flex items-center justify-between" style={{ ...mt.accentStyle, ...mt.borderStyle }}>
            <span>PRO TOOLS MENU</span>
            <button onClick={() => setContextMenu(null)} className="opacity-65 hover:opacity-100 cursor-pointer">
              <X className="w-3 h-3" />
            </button>
          </div>

          <div className="p-1 space-y-0.5">
            <button
              onClick={handleToggleActorHighlight}
              className="w-full text-left px-2.5 py-1.5 rounded font-medium flex items-center gap-2 transition cursor-pointer hover:opacity-80"
              style={script.isActorHighlightingActive ? mt.primaryBtnStyle : undefined}
            >
              <Palette className="w-3.5 h-3.5 shrink-0" style={script.isActorHighlightingActive ? undefined : mt.accentStyle} />
              <span>
                Actor Highlight: {script.isActorHighlightingActive ? 'Active' : 'Off'}
              </span>
            </button>

            {contextMenu.selectedText && (
              <>
                <button
                  onClick={handleAddWriterNote}
                  className="w-full text-left px-2.5 py-1.5 rounded hover:opacity-75 font-medium flex items-center gap-2 transition cursor-pointer"
                >
                  <StickyNote className="w-3.5 h-3.5 shrink-0" style={mt.accentStyle} />
                  <span>Add Writer Note</span>
                </button>

                <button
                  onClick={handleTagProp}
                  className="w-full text-left px-2.5 py-1.5 rounded hover:opacity-75 font-medium flex items-center gap-2 transition cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5 shrink-0" style={mt.accentStyle} />
                  <span>Tag as Prop</span>
                </button>

                <button
                  onClick={handleTagWardrobe}
                  className="w-full text-left px-2.5 py-1.5 rounded hover:opacity-75 font-medium flex items-center gap-2 transition cursor-pointer"
                >
                  <Shirt className="w-3.5 h-3.5 shrink-0" style={mt.accentStyle} />
                  <span>Tag as Wardrobe</span>
                </button>
              </>
            )}

            <button
              onClick={handleReadScene}
              className="w-full text-left px-2.5 py-1.5 rounded hover:opacity-75 font-medium flex items-center gap-2 transition cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" style={mt.accentStyle} />
              <span>Read This Scene Aloud</span>
            </button>

            <button
              onClick={handleAlternateDialogue}
              className="w-full text-left px-2.5 py-1.5 rounded hover:opacity-75 font-medium flex items-center gap-2 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" style={mt.accentStyle} />
              <span>Set Alternate Dialogue</span>
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
