import { ScreenplayDocument } from '../types';

export const APP_BRAND_NAME = 'Screenwriter Pro';
export const APP_ATTRIBUTION_TEXT = 'Written in Screenwriter Pro';

/**
 * Attaches discreet software attribution metadata to exported .screenplay project files
 * without mutating the live in-memory editor state.
 */
export function withProjectExportMetadata(doc: ScreenplayDocument): ScreenplayDocument {
  return {
    ...doc,
    application: APP_ATTRIBUTION_TEXT,
  };
}
