import type { CardId } from "@/lib/copy/build";

// Flat palette only: no gradients, glow, shadow or glass.
export const P = {
  ink: "#121212",
  lime: "#C6F432",
  pink: "#FF4FA0",
  blue: "#2D46F5",
  tangerine: "#FF6B1A",
  lilac: "#B9A6FF",
  forest: "#0D3B2E",
  cream: "#F4EFE6",
} as const;
export type PaletteKey = keyof typeof P;

export const BAND = { red: "#FF4D4D", yellow: "#FFD43B", green: "#3DDC84", empty: "#262626" } as const;

export interface CardPalette {
  bg: string;
  accent: string;
  text: string;
}

const pal = (bg: PaletteKey, accent: PaletteKey, text: PaletteKey = "ink"): CardPalette => ({ bg: P[bg], accent: P[accent], text: P[text] });

export const CARD_PALETTES: Record<CardId, CardPalette> = {
  sleep: pal("lime", "blue"),
  heatmap: pal("ink", "lime", "lime"),
  strain: pal("tangerine", "cream"),
  hrv: pal("blue", "pink", "lime"),
  sports: pal("pink", "cream"),
  zones: pal("lilac", "lime"),
  streaks: pal("forest", "pink", "lime"),
  compare: pal("cream", "tangerine"),
  persona: pal("pink", "lime"),
  summary: pal("forest", "pink", "lime"),
  closing: pal("lime", "blue"),
};

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** mix(a, b, t) = b + (a - b) * t per channel, so t = 1 gives a. */
export function mix(a: string, b: string, t: number): string {
  const A = rgb(a);
  const B = rgb(b);
  return `#${A.map((v, i) => Math.round(B[i] + (v - B[i]) * t).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/** Muted text: 60 percent of the text colour over the card colour. */
export function muted(p: CardPalette): string {
  return mix(p.text, p.bg, 0.6);
}
