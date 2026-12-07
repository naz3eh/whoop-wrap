import { capHeight } from "../metrics";
import { foot, footer, header, M, strip, W, type Builder } from "./builder";
import type { LayoutInput } from "./types";

// split: the number stack on the left 45 percent, a tall chart on the right 55 percent. The
// illustration is a small stamp in the number column under the headline (with an optional second
// stamp beside it), so it never sits on the chart.

export const SPLIT = { left: M, leftW: 400, chartX: 520, chartY: 200, chartW: W - M - 520, chartH: 1500 } as const;

export async function split(b: Builder, i: LayoutInput) {
  const { copy, frame } = i;
  header(b, frame);

  const size = b.fit(copy.hero, "S", SPLIT.leftW, 340);
  const base = 220 + capHeight("S", size);
  const hero = b.text({ text: copy.hero, x: M, baseline: base, font: "S", size, color: b.c.fg, hero: true });
  const unitLast = b.lines({ text: copy.heroUnit, x: M, baseline: b.below(hero, "B", 36, 24), width: SPLIT.leftW, font: "B", size: 36, color: b.c.accentText, maxLines: 2, lineHeight: 44 });
  const headLast = b.lines({ text: copy.head, x: M, baseline: unitLast + 104, width: SPLIT.leftW, font: "M", size: 40, color: b.c.fg, maxLines: 5, lineHeight: 50, tracking: -0.015, head: true });

  // The stamp shrinks when the strip below needs the room.
  const rows = copy.strip.length;
  const last = copy.foot ? 1520 : 1700;
  const maxBase = last - Math.max(0, rows - 1) * 180 - 60;
  const probe = await i.getArt(i.art, b.c.accent, 240);
  const inkH = probe.box.y1 - probe.box.y0;
  const artSize = Math.round(Math.min(i.art2 ? 190 : 240, (maxBase - 140 - (headLast + 56)) / inkH));
  const art = await i.getArt(i.art, b.c.accent, artSize);
  const y = headLast + 56 - art.box.y0 * artSize;
  b.image(art, M - art.box.x0 * artSize, y, artSize);
  let artBottom = y + art.box.y1 * artSize;
  if (i.art2) {
    const second = await i.getArt(i.art2, b.c.fg, artSize);
    const x2 = M + (art.box.x1 - art.box.x0) * artSize + 24 - second.box.x0 * artSize;
    const y2 = headLast + 56 + ((art.box.y1 - art.box.y0) - (second.box.y1 - second.box.y0)) * artSize - second.box.y0 * artSize;
    b.image(second, x2, y2, artSize);
    artBottom = Math.max(artBottom, y2 + second.box.y1 * artSize);
  }

  i.chart(b, { x: SPLIT.chartX, y: SPLIT.chartY, w: SPLIT.chartW, h: SPLIT.chartH });
  strip(b, copy.strip, { x: M, width: SPLIT.leftW, baseline: Math.min(artBottom + 140, maxBase), maxSize: 96, vertical: true, rowGap: 180 });
  foot(b, copy.foot, { width: SPLIT.leftW, maxLines: 4 });
  footer(b, frame);
}
