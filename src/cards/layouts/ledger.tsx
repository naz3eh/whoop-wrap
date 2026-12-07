import { capHeight } from "../metrics";
import { chartHeight, foot, footer, grid, header, M, table, W, type Builder } from "./builder";
import type { LayoutInput } from "./types";

// ledger: no bleed. A 300 px stamp top-right with the headline beside it, the hero across the
// full width, then the chart, then a table of three to five labelled rows with hairline rules and
// right-aligned numbers, set against the footer. The chart takes the height in between, so a
// short table never leaves a dead band. The summary card swaps the table for a three-column grid.

export const STAMP = 300;
const ROW = 132;

export async function ledger(b: Builder, i: LayoutInput) {
  const { copy, frame } = i;
  const art = await i.getArt(i.art, b.c.accent, STAMP);
  b.image(art, W - M - STAMP, 150, STAMP);
  header(b, frame);

  b.lines({ text: copy.head, x: M, baseline: 236, width: W - 2 * M - STAMP - 40, font: "M", size: 42, color: b.c.fg, maxLines: 4, lineHeight: 52, tracking: -0.015, head: true });

  const size = b.fit(copy.hero, "S", W - 2 * M, 290);
  const heroBase = 520 + capHeight("S", 290);
  const hero = b.text({ text: copy.hero, x: M, baseline: heroBase, font: "S", size, color: b.c.fg, hero: true });
  b.lines({ text: copy.heroUnit, x: M, baseline: b.below(hero, "B", 40, 24), width: W - 2 * M, font: "B", size: 40, color: b.c.accentText, maxLines: 1 });

  const chartTop = heroBase + 136 + Math.max(0, b.descent(copy.hero, "S", size) - 20);
  const bottom = copy.foot ? 1640 : 1716;
  if (copy.grid?.length) {
    // Two grid rows of about 230 px sit on the footer; the chart (the year mosaic) fills above.
    const rows = Math.ceil(copy.grid.length / 3);
    const gridTop = bottom - rows * 230 + 20;
    i.chart(b, { x: M, y: chartTop, w: W - 2 * M, h: Math.max(i.chartH ?? 130, gridTop - 80 - chartTop) });
    grid(b, copy.grid, { y: gridTop, rowH: 230 });
  } else {
    const rows = copy.rows.length ? copy.rows : copy.strip;
    if (i.strip) {
      // A proportion strip keeps its own height; the rows spread into the rest of the card.
      const h = chartHeight(b, i.chart, M, W - 2 * M);
      i.chart(b, { x: M, y: chartTop, w: W - 2 * M, h });
      table(b, rows, { y: chartTop + h + 64, bottom, maxRowH: 200 });
    } else {
      const tableTop = bottom - rows.length * ROW;
      // The chart takes the room down to the table; its set height is only a floor when room is short.
      const room = tableTop - 64 - chartTop;
      i.chart(b, { x: M, y: chartTop, w: W - 2 * M, h: room >= 130 ? room : (i.chartH ?? 130) });
      table(b, rows, { y: tableTop, bottom });
    }
  }
  foot(b, copy.foot);
  footer(b, frame);
}
