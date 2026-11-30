/**
 * Runtime SVG & Canvas gold film reel fallback ensuring browser tabs and
 * desktop shortcuts always render ReelDraft's gold reel instead of a blank page.
 */
const GOLD_REEL_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'>" +
  "<rect width='64' height='64' rx='13' fill='%230f172a'/>" +
  "<circle cx='32' cy='31' r='19' fill='%23f59e0b'/>" +
  "<circle cx='32' cy='31' r='15' fill='%23fbbf24'/>" +
  "<circle cx='32' cy='31' r='4' fill='%230f172a'/>" +
  "<circle cx='32' cy='21' r='3.5' fill='%230f172a'/>" +
  "<circle cx='42' cy='28' r='3.5' fill='%230f172a'/>" +
  "<circle cx='38' cy='39' r='3.5' fill='%230f172a'/>" +
  "<circle cx='26' cy='39' r='3.5' fill='%230f172a'/>" +
  "<circle cx='22' cy='28' r='3.5' fill='%230f172a'/>" +
  "<path d='M32 48 h20 a2 2 0 0 1 0 3 H32 Z' fill='%23f59e0b'/>" +
  '</svg>';

export const GOLD_REEL_SVG_URL = `data:image/svg+xml,${GOLD_REEL_SVG}`;

export function createCanvasReelFallbackUrl(size = 192): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return GOLD_REEL_SVG_URL;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(size / 2, size * 0.48, size * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(size / 2, size * 0.48, size * 0.06, 0, Math.PI * 2);
    ctx.fill();
    return canvas.toDataURL('image/png');
  } catch {
    return GOLD_REEL_SVG_URL;
  }
}

export function ensurePwaIconFallbacks(): void {
  if (typeof document === 'undefined') return;
  const iconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (iconEl) {
    const probe = new Image();
    probe.onerror = () => {
      iconEl.href = GOLD_REEL_SVG_URL;
    };
    probe.src = iconEl.href;
  }
}
