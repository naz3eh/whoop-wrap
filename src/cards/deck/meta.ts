import { PALETTE, type GroundName } from "@/design/palette";
import type { DeckId } from "@/lib/copy/deck";

// Card facts the browser needs too (the viewer's frame colour, which cards have X and OG
// versions). No fonts or art here, so it is safe to import from client components.

export const CARD_GROUND: Record<DeckId, GroundName> = {
  favourite: "iron",
  load: "chalk",
  lifting: "plum",
  hardest: "plate",
  week: "teal",
  distance: "teal",
  climb: "iron",
  steps: "chalk",
  zones: "iron",
  recovery: "chalk",
  sleep: "iron",
  nights: "plum",
  sleepneed: "chalk",
  hrv: "plum",
  heart: "plate",
  vitals: "teal",
  summary: "gold",
  strainday: "plate",
};

/** The ground colour of a card, for the viewer frame behind the PNG while it loads. */
export const groundHex = (id: DeckId): string => PALETTE[CARD_GROUND[id]];

/** The cards that also exist at the X (1200 x 675) and OG (1200 x 630) sizes. */
export const WIDE_IDS = ["favourite", "hardest", "distance", "recovery", "sleep", "summary"] as const satisfies readonly DeckId[];
export type WideId = (typeof WIDE_IDS)[number];

export const isWideCard = (id: string): id is WideId => (WIDE_IDS as readonly string[]).includes(id);
