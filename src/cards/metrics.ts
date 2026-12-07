// Measured font metrics (units per em) of the bundled static instances.
export type FontKey = "D" | "M" | "B" | "X" | "S";

export const FONT_METRICS: Record<FontKey, { ascent: number; descent: number; em: number; cap: number }> = {
  // Bricolage Grotesque condensed ExtraBold: ascent 930, descent 270, em 1000.
  D: { ascent: 930, descent: 270, em: 1000, cap: 0.7 },
  // Inter (Medium, Bold, ExtraBold): ascent 1984, descent 494, em 2048.
  M: { ascent: 1984, descent: 494, em: 2048, cap: 0.727 },
  B: { ascent: 1984, descent: 494, em: 2048, cap: 0.727 },
  X: { ascent: 1984, descent: 494, em: 2048, cap: 0.727 },
  // Big Shoulders Display Black: hhea ascent 1968, descent 426, em 2000, cap height 1600.
  S: { ascent: 1968, descent: 426, em: 2000, cap: 0.8 },
};

export const FONT_FAMILY: Record<FontKey, { family: string; weight: 500 | 700 | 800 | 900 }> = {
  D: { family: "Bricolage", weight: 800 },
  M: { family: "Inter", weight: 500 },
  B: { family: "Inter", weight: 700 },
  X: { family: "Inter", weight: 800 },
  S: { family: "Big Shoulders Display", weight: 900 },
};

/**
 * Satori positions line boxes, not baselines. For font size S and line height L (px), the
 * baseline sits at (L - (asc + desc) * S) / 2 + asc * S below the top of the line box, with asc
 * and desc as fractions of the em. Returns the line-box top that puts the baseline at `baseline`.
 */
export function topForBaseline(baseline: number, font: FontKey, size: number, lineHeight: number): number {
  const m = FONT_METRICS[font];
  const asc = m.ascent / m.em;
  const desc = m.descent / m.em;
  return baseline - ((lineHeight - (asc + desc) * size) / 2 + asc * size);
}

export function capHeight(font: FontKey, size: number): number {
  return FONT_METRICS[font].cap * size;
}
