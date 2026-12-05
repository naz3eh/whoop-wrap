import { CARD_IDS, X_CARD_IDS } from "../../src/lib/copy/build";
import { DEMO_PERSONAS } from "../../src/lib/demo/generate";

export const PERSONAS = DEMO_PERSONAS;

export interface Target {
  persona: string;
  id: string;
  size: "story" | "x" | "og";
  file: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function targets(): Target[] {
  const out: Target[] = [];
  for (const persona of PERSONAS) {
    CARD_IDS.forEach((id, i) => out.push({ persona, id, size: "story", file: `renders/${persona}/story-${pad(i + 1)}-${id}.png` }));
    X_CARD_IDS.forEach((id, i) => {
      out.push({ persona, id, size: "x", file: `renders/${persona}/x-${pad(i + 1)}-${id}.png` });
      out.push({ persona, id, size: "og", file: `renders/${persona}/og-${pad(i + 1)}-${id}.png` });
    });
  }
  return out;
}

/** Card number to Vraj reference image, per the build prompt. */
export const REFERENCE: Record<string, string> = {
  sleep: "vraj-01.jpg",
  heatmap: "vraj-09.jpg",
  strain: "vraj-05.jpg",
  hrv: "vraj-03.jpg",
  sports: "vraj-04.jpg",
  zones: "vraj-11.jpg",
  streaks: "vraj-06.jpg",
  compare: "vraj-02.jpg",
  persona: "vraj-10.jpg",
  summary: "vraj-12.jpg",
  closing: "vraj-13.jpg",
};
