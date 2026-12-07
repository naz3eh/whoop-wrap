import { isWideCard } from "../../src/cards/deck/meta";
import { buildDeck, type DeckId } from "../../src/lib/copy/deck";
import { DEMO_PERSONAS } from "../../src/lib/demo/generate";
import { demoStats } from "../../src/lib/demo/stats";

export const PERSONAS = DEMO_PERSONAS;

export interface Target {
  persona: string;
  id: DeckId;
  size: "story" | "x" | "og";
  file: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Every image a demo persona's wrap produces: each card of its deck at the story size, and the
 * wide cards of that deck at the X and OG sizes, numbered within their own set.
 */
export function targets(): Target[] {
  const out: Target[] = [];
  for (const persona of PERSONAS) {
    const deck = buildDeck(demoStats(persona)).map((d) => d.id);
    deck.forEach((id, i) => out.push({ persona, id, size: "story", file: `renders/${persona}/story-${pad(i + 1)}-${id}.png` }));
    deck.filter(isWideCard).forEach((id, i) => {
      out.push({ persona, id, size: "x", file: `renders/${persona}/x-${pad(i + 1)}-${id}.png` });
      out.push({ persona, id, size: "og", file: `renders/${persona}/og-${pad(i + 1)}-${id}.png` });
    });
  }
  return out;
}
