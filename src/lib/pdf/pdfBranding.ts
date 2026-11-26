import { jsPDF } from 'jspdf';
import { ElementType, ScreenplayDocument } from '../../types';
import { APP_ATTRIBUTION_TEXT, APP_BRAND_NAME } from '../exportBranding';

/**
 * Embeds discreet software attribution inside the PDF file properties.
 */
export function applyPdfMetadata(doc: jsPDF, script: ScreenplayDocument): void {
  doc.setProperties({
    title: script.titlePage?.title || script.title || 'Untitled Screenplay',
    subject: APP_ATTRIBUTION_TEXT,
    author: script.titlePage?.author || script.author || '',
    keywords: `Screenplay, ${APP_BRAND_NAME}`,
    creator: APP_ATTRIBUTION_TEXT,
  });
}

/**
 * Places a 6pt light-grey (#CCCCCC) micro-footer in the bottom margin of the Title Page only.
 */
export function renderPdfTitleMicroFooter(doc: jsPDF): void {
  doc.setFont('courier', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(204, 204, 204);
  doc.text(APP_ATTRIBUTION_TEXT, 306, 760, { align: 'center' });
  doc.setTextColor(0, 0, 0);
}

/**
 * Places a tiny subtle brand note underneath FADE OUT. (or final line) on the very last page.
 */
export function renderPdfFinalEndNote(
  doc: jsPDF,
  currentY: number,
  lastElementType?: ElementType
): void {
  const noteY = Math.min(currentY + 4, 758);
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(204, 204, 204);

  if (lastElementType === 'TRANSITION') {
    doc.text(APP_ATTRIBUTION_TEXT, 540, noteY, { align: 'right' });
  } else {
    doc.text(APP_ATTRIBUTION_TEXT, 306, noteY, { align: 'center' });
  }

  doc.setTextColor(0, 0, 0);
}
