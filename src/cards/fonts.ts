import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse, type Font } from "opentype.js";
import type * as opentype from "opentype.js";
import type { Measure } from "./fit";
import { FONT_FAMILY, type FontKey } from "./metrics";

// Server-only: reads the bundled fonts once per instance. next.config.ts traces these files into
// the card route's serverless function.

const FILES: Record<FontKey, string> = {
  D: "BricolageCond-ExtraBold.ttf",
  M: "Inter-Medium.ttf",
  B: "Inter-Bold.ttf",
  X: "Inter-ExtraBold.ttf",
  S: "BigShouldersDisplay-Black.ttf",
};

export interface LoadedFonts {
  satori: { name: string; data: ArrayBuffer; weight: 500 | 700 | 800 | 900; style: "normal" }[];
  measure: Measure;
  /** Ink extent of the text above (top, positive) and below (bottom, positive) the baseline, in px. */
  vbounds: (text: string, font: FontKey, size: number) => { top: number; bottom: number };
  hasGlyph: (ch: string) => boolean;
}

let cache: Promise<LoadedFonts> | null = null;

/**
 * Advance width with kerning. Measured glyph by glyph with GPOS kerning pairs: opentype.js's own
 * text pipeline runs GSUB lookups that it cannot handle in Inter (lookup type 6, format 2), and
 * substitutions do not change Latin widths here.
 */
export function advance(font: Font, text: string, size: number): number {
  const scale = size / font.unitsPerEm;
  let total = 0;
  let prev: opentype.Glyph | null = null;
  for (const ch of text) {
    const g = font.charToGlyph(ch);
    total += g.advanceWidth ?? 0;
    if (prev) total += font.getKerningValue(prev, g);
    prev = g;
  }
  return total * scale;
}

export function fontsDir(): string {
  return path.join(process.cwd(), "src/assets/fonts");
}

async function load(): Promise<LoadedFonts> {
  const keys = Object.keys(FILES) as FontKey[];
  const buffers = await Promise.all(keys.map((k) => readFile(path.join(fontsDir(), FILES[k]))));
  const ab = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  const parsed = Object.fromEntries(keys.map((k, i) => [k, parse(ab(buffers[i]))])) as Record<FontKey, Font>;
  const measure: Measure = (text, font, size, tracking = 0) => {
    const f = parsed[font];
    return advance(f, text, size) + tracking * size * [...text].length;
  };
  const vbounds = (text: string, font: FontKey, size: number) => {
    const f = parsed[font];
    let yMax = 0;
    let yMin = 0;
    for (const ch of text) {
      const g = f.charToGlyph(ch);
      const bb = g.getBoundingBox();
      if (bb.y2 > yMax) yMax = bb.y2;
      if (bb.y1 < yMin) yMin = bb.y1;
    }
    const scale = size / f.unitsPerEm;
    return { top: yMax * scale, bottom: -yMin * scale };
  };
  return {
    vbounds,
    satori: keys.map((k, i) => ({ name: FONT_FAMILY[k].family, data: ab(buffers[i]), weight: FONT_FAMILY[k].weight, style: "normal" as const })),
    measure,
    // A first name must exist in every face that might draw it.
    hasGlyph: (ch) => keys.every((k) => parsed[k].hasChar(ch)),
  };
}

export function loadFonts(): Promise<LoadedFonts> {
  cache ??= load();
  return cache;
}
