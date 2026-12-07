import type { FontKey } from "./metrics";

// Pure text fitting. `Measure` returns the advance width in px of a string at a size and
// tracking (in em), with kerning. A 2 percent safety margin covers small differences between
// opentype.js and satori's shaping.

export type Measure = (text: string, font: FontKey, size: number, trackingEm?: number) => number;

export const SAFETY = 1.02;
const ELLIPSIS = "…";

function width(measure: Measure, text: string, font: FontKey, size: number, tracking = 0): number {
  return measure(text, font, size, tracking) * SAFETY;
}

/** Largest size up to maxSize at which the text fits maxWidth (never below minSize). */
export function fitNumber(measure: Measure, text: string, font: FontKey, maxWidth: number, maxSize: number, tracking = 0, minSize = 20): number {
  const w = width(measure, text, font, maxSize, tracking);
  if (w <= maxWidth) return maxSize;
  return Math.max(minSize, Math.floor((maxSize * maxWidth) / w));
}

/** Cuts the text and adds an ellipsis until it fits. */
export function truncate(measure: Measure, text: string, font: FontKey, size: number, maxWidth: number, tracking = 0): string {
  if (width(measure, text, font, size, tracking) <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && width(measure, t.trimEnd() + ELLIPSIS, font, size, tracking) > maxWidth) t = t.slice(0, -1);
  return t.trimEnd() + ELLIPSIS;
}

/** Shrinks a label down to minSize, then truncates. */
export function fitLabel(measure: Measure, text: string, font: FontKey, maxSize: number, maxWidth: number, minSize: number, tracking = 0) {
  const size = fitNumber(measure, text, font, maxWidth, maxSize, tracking, minSize);
  return { size, text: truncate(measure, text, font, size, maxWidth, tracking) };
}

function greedy(words: string[], maxWidth: number, lineWidth: (s: string) => number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (!cur || lineWidth(next) <= maxWidth) cur = next;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Greedy wrap, then a binary search for the narrowest width that keeps the same line count, so
 * the lines are balanced and no word is left alone on the last line.
 */
export function balanceLines(words: string[], maxWidth: number, lineWidth: (s: string) => number): string[] {
  const lines = greedy(words, maxWidth, lineWidth);
  if (lines.length < 2) return lines;
  let lo = Math.max(...words.map(lineWidth));
  let hi = maxWidth;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (greedy(words, mid, lineWidth).length <= lines.length) hi = mid;
    else lo = mid;
  }
  return greedy(words, Math.min(maxWidth, hi + 0.5), lineWidth);
}

/** Wraps into at most maxLines, truncating the last line with an ellipsis if needed. */
export function fitLines(measure: Measure, text: string, font: FontKey, size: number, maxWidth: number, maxLines: number, tracking = 0): string[] {
  const lw = (s: string) => width(measure, s, font, size, tracking);
  // Plain spaces only: a no-break space keeps a number on the same line as its unit.
  const lines = balanceLines(text.split(/ +/).filter(Boolean), maxWidth, lw);
  if (lines.length <= maxLines) return lines;
  const head = lines.slice(0, maxLines - 1);
  return [...head, truncate(measure, lines.slice(maxLines - 1).join(" "), font, size, maxWidth, tracking)];
}

/** Tries each size until the headline fits maxLines, then truncates at the smallest size. */
export function fitHeadline(measure: Measure, text: string, sizes: readonly number[], maxWidth: number, maxLines: number, tracking = -0.025) {
  for (const size of sizes) {
    const lw = (s: string) => width(measure, s, "M", size, tracking);
    const words = text.split(/\s+/).filter(Boolean);
    const lines = balanceLines(words, maxWidth, lw);
    // A single word wider than the column also counts as not fitting.
    if (lines.length <= maxLines && lines.every((l) => lw(l) <= maxWidth)) return { size, lines };
  }
  const size = sizes[sizes.length - 1];
  return { size, lines: fitLines(measure, text, "M", size, maxWidth, maxLines, tracking) };
}
