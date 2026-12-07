import { capHeight } from "../metrics";
import { chartHeight, foot, footer, header, M, strip, W, type Builder } from "./builder";
import type { LayoutInput } from "./types";

// poster: the illustration fills the top of the card and bleeds off the top and both sides. The
// hero sits bottom-left under the art, then the unit, the headline, the chart and the strip.
// Everything from the hero down sits at fixed positions for a given chart height, so a short
// name and a long one put the strip in the same place.

export async function poster(b: Builder, i: LayoutInput) {
  const { copy, frame } = i;
  // A proportion strip takes the height its labels need; other charts their set height.
  const chartH = i.strip ? chartHeight(b, i.chart, M, W - 2 * M) : (i.chartH ?? 130);
  const stripBase = copy.foot ? 1560 : 1610;
  const chartTop = stripBase - 118 - chartH;
  // Room for a two-line headline above the chart.
  const headBase = chartTop - 100;
  const unitBase = headBase - 74;
  // The hero's lowest ink (a comma, a descender) stays 24 px over the unit line.
  const heroSize = b.fit(copy.hero, "S", W - 2 * M, 270);
  const heroBase = unitBase - capHeight("B", 40) - 24 - b.descent(copy.hero, "S", heroSize);
  const size = heroSize;

  // The art's inked part sits between the header and the tallest hero this card could have,
  // 28 px clear of both, as large as that space allows.
  const room = heroBase - capHeight("S", 270) - 28 - 150;
  const probe = await i.getArt(i.art, b.c.accent, 1080);
  const inkH = probe.box.y1 - probe.box.y0;
  const artSize = Math.round(Math.min(1180, room / inkH));
  const art = await i.getArt(i.art, b.c.accent, artSize);
  const cx = (art.box.x0 + art.box.x1) / 2;
  b.image(art, W / 2 - cx * artSize, 150 + (room - inkH * artSize) - art.box.y0 * artSize, artSize);
  header(b, frame);

  b.text({ text: copy.hero, x: M, baseline: heroBase, font: "S", size, color: b.c.fg, hero: true });
  b.text({ text: copy.heroUnit, x: M, baseline: unitBase, font: "B", size: 40, color: b.c.accentText });
  b.lines({ text: copy.head, x: M, baseline: headBase, width: W - 2 * M, font: "M", size: 42, color: b.c.fg, maxLines: 2, lineHeight: 50, tracking: -0.015, head: true });

  i.chart(b, { x: M, y: chartTop, w: W - 2 * M, h: chartH });
  strip(b, copy.strip, { x: M, width: W - 2 * M, baseline: stripBase, maxSize: 112 });
  foot(b, copy.foot);
  footer(b, frame);
}
