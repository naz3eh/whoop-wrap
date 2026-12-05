import { ImageResponse } from "next/og";
import { buildCopy, CARD_IDS, X_CARD_IDS, type CardId, type XCardId } from "@/lib/copy/build";
import type { WrapStats } from "@/lib/stats/schema";
import { sanitizeFirstName } from "@/lib/stats/name";
import { CardFrame } from "./Frame";
import { loadFonts } from "./fonts";
import { STORY_HEROES } from "./heroes/story";
import { X_HEROES } from "./heroes/x";
import { SIZES, type CardSize } from "./sizes";
import { CARD_PALETTES } from "./tokens";

export function isCardId(id: string): id is CardId {
  return (CARD_IDS as readonly string[]).includes(id);
}

export function isXCard(id: CardId): id is XCardId {
  return (X_CARD_IDS as readonly string[]).includes(id);
}

/** Only the six X cards exist at the x and og sizes. */
export function sizeAllowed(id: CardId, size: CardSize): boolean {
  return size === "story" || isXCard(id);
}

export async function renderCard(id: CardId, size: CardSize, stats: WrapStats, opts: { host: string; headers?: Record<string, string> }) {
  const fonts = await loadFonts();
  // Re-check the first name against the real font files on the server.
  const safe: WrapStats = { ...stats, meta: { ...stats.meta, firstName: sanitizeFirstName(stats.meta.firstName, fonts.hasGlyph) } };
  const copy = buildCopy(safe)[id];
  const s = SIZES[size];
  const index = size === "story" ? CARD_IDS.indexOf(id) + 1 : X_CARD_IDS.indexOf(id as XCardId) + 1;
  const hero = size === "story" ? STORY_HEROES[id] : X_HEROES[id as XCardId];
  return new ImageResponse(
    <CardFrame s={s} pal={CARD_PALETTES[id]} measure={fonts.measure} stats={safe} copy={copy} index={index} host={opts.host} hero={hero} />,
    { width: s.W, height: s.H, fonts: fonts.satori, headers: opts.headers },
  );
}
