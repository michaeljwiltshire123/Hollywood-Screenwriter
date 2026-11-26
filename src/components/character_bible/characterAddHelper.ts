import { ScreenplayDocument } from '../../types';

export function normaliseCharacterName(rawName: string): string {
  return rawName.trim().toUpperCase().replace(/\s*\(.*?\)\s*/g, '').trim();
}

export function addCharacterToScript(
  script: ScreenplayDocument,
  rawName: string
): { updated: ScreenplayDocument; name: string } | null {
  const name = normaliseCharacterName(rawName);
  if (!name) return null;
  const currentBibles = script.characterBibles || {};
  if (currentBibles[name]) return { updated: script, name };
  return {
    name,
    updated: {
      ...script,
      characterBibles: { ...currentBibles, [name]: {} },
      updatedAt: new Date().toISOString(),
    },
  };
}
