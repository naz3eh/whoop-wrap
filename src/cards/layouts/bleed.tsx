import { capHeight } from "../metrics";
import { foot, footer, header, M, strip, W, type Builder } from "./builder";
import type { LayoutInput } from "./types";

// bleed: the chart runs the full width between the side margins, across the middle of the card,
// with the hero set into its top-left corner, right under the headline. Strip below, a 260 px
// stamp bottom-right.

export const BLEED = { bottom: 1430, stamp: 260 } as const;

export async function bleed(b: Builder, i: LayoutInput) {
  const { copy, frame } = i;
  const art = await i.getArt(i.art, b.c.fg, BLEED.stamp);
  b.image(art, W - M - BLEED.stamp, 1764 - 44 - BLEED.stamp, BLEED.stamp);
  header(b, frame);
  const headLast = b.lines({ text: copy.head, x: M, baseline: 232, width: W - 2 * M, font: "M", size: 44, color: b.c.fg, maxLines: 3, lineHeight: 54, tracking: -0.015, head: true });

  const size = b.fit(copy.hero, "S", 620, 260);
  const heroBase = headLast + 70 + capHeight("S", size);
  const hero = b.text({ text: copy.hero, x: M, baseline: heroBase, font: "S", size, color: b.c.fg, hero: true });
  const unitBase = b.below(hero, "B", 38, 24);
  b.lines({ text: copy.heroUnit, x: M, baseline: unitBase, width: W - 2 * M, font: "B", size: 38, color: b.c.fg, maxLines: 1 });

  const chartTop = unitBase + 64;
  i.chart(b, { x: M, y: chartTop, w: W - 2 * M, h: BLEED.bottom - chartTop });

  const width = W - 2 * M - BLEED.stamp - 32;
  strip(b, copy.strip, { x: M, width, baseline: 1552, maxSize: 96 });
  foot(b, copy.foot, { width });
  footer(b, frame);
}
