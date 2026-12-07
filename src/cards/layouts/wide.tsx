import { mixHex } from "@/design/color";
import { APP_NAME } from "@/config/brand";
import { capHeight } from "../metrics";
import { chartHeight, grid, strip, type Builder } from "./builder";
import type { LayoutInput } from "./types";

// wide: the X (1200 x 675) and OG (1200 x 630) sizes of the six shareable cards. The story idea
// in a compact form: the number stack on the left (hero, unit, headline, strip), the card's chart
// on the right with the illustration as a small stamp above it. A gauge card puts the dial on the
// right with the art inside its ring; the summary puts the year mosaic and the metric grid there.

export const WIDE_M = 56;
/** Top and bottom margin of the wide sizes: the header and footer sit closer to the edge. */
export const WIDE_MY = 24;
/** Width of the left number column, and where the right column starts. */
export const WIDE_LEFT_W = 500;
export const WIDE_RIGHT = WIDE_M + WIDE_LEFT_W + 48;
export const WIDE_SIZES = { x: { W: 1200, H: 675 }, og: { W: 1200, H: 630 } } as const;
export type WideSize = keyof typeof WIDE_SIZES;

const LEFT_W = WIDE_LEFT_W;
const TOP = 112;
const STAMP = 112;

export async function wide(b: Builder, i: LayoutInput) {
  const { copy, frame } = i;
  const { W, H, M } = b;
  const right = WIDE_RIGHT;
  const rightW = W - M - right;
  const bottom = H - 92;

  // Header and footer, set small.
  b.text({ text: `${APP_NAME} ${frame.year}`.toUpperCase(), x: M, baseline: 74, font: "B", size: 20, color: b.c.fg, tracking: 0.14 });
  b.rect(M, H - 64, W - 2 * M, 2, b.c.rule);
  const rangeW = b.width(frame.range, "M", 20);
  b.text({ text: b.truncate(frame.host, "B", 20, W - 2 * M - rangeW - 40), x: M, baseline: H - 30, font: "B", size: 20, color: b.c.fg });
  b.text({ text: frame.range, right: M, baseline: H - 30, font: "M", size: 20, color: b.c.muted });

  // Left: the number stack, flowing down from the top, and the strip set on the bottom.
  const items = (copy.grid?.length ? [] : copy.strip.length ? copy.strip : copy.rows).slice(0, 3);
  // A footnote takes two short lines on the bottom; the strip sits above it.
  const stripBase = bottom - 56 - (copy.foot ? 80 : 0);
  const stripTop = items.length ? stripBase - capHeight("S", 64) : bottom;
  // The hero gives up size before the headline gives up its second line.
  let size = b.fit(copy.hero, "S", LEFT_W, H > 650 ? 170 : 150);
  const headBaseFor = (sz: number) => TOP + capHeight("S", sz) + b.descent(copy.hero, "S", sz) + 18 + capHeight("B", 26) + 52;
  while (size > 90 && stripTop - 36 - headBaseFor(size) < 32) size -= 6;
  const heroBase = TOP + capHeight("S", size);
  const hero = b.text({ text: copy.hero, x: M, baseline: heroBase, font: "S", size, color: b.c.fg, hero: true });
  const unitBase = b.below(hero, "B", 26, 18);
  const unitLast = b.lines({ text: copy.heroUnit, x: M, baseline: unitBase, width: LEFT_W, font: "B", size: 26, color: b.c.accentText, maxLines: 2, lineHeight: 32 });
  const headRoom = Math.max(1, Math.floor((stripTop - 36 - (unitLast + 52)) / 32) + 1);
  b.lines({ text: copy.head, x: M, baseline: unitLast + 52, width: LEFT_W, font: "M", size: 26, color: b.c.fg, maxLines: Math.min(3, headRoom), lineHeight: 32, tracking: -0.01, head: true });
  if (items.length) strip(b, items, { x: M, width: LEFT_W, baseline: stripBase, maxSize: 64, labelSize: 20 });
  if (copy.foot) b.lines({ text: copy.foot, x: M, baseline: bottom - 30, width: LEFT_W, font: "M", size: 18, color: b.c.fg, maxLines: 2, lineHeight: 22 });

  // Right: the chart.
  if (i.gauge) {
    // Room above the ring for its tick label, and under it for the zone band and its labels.
    const top = 84;
    // A label too wide for its zone drops to a second row, so the band keeps room for two.
    const band = i.band ? 120 : 0;
    const side = Math.min(rightW, bottom - top - band);
    const box = { x: right + (rightW - side) / 2, y: top + (bottom - top - band - side) / 2, w: side, h: side };
    i.chart(b, box);
    // The art sits inside the ring, at the dial's low contrast, clear of the arc.
    const r = side / 2 - 56;
    const artSize = Math.round(r * 1.05);
    const art = await i.getArt(i.art, mixHex(b.c.tone, b.c.ground, 0.65), artSize);
    const cx = box.x + side / 2;
    const cy = box.y + side / 2;
    const inkW = (art.box.x1 - art.box.x0) * artSize;
    const inkH = (art.box.y1 - art.box.y0) * artSize;
    b.image(art, cx - inkW / 2 - art.box.x0 * artSize, cy - inkH / 2 - art.box.y0 * artSize, artSize);
    return;
  }

  const stamp = await i.getArt(i.art, b.c.accent, STAMP);
  const sx = W - M - (stamp.box.x1 * STAMP);
  b.image(stamp, sx, 36 - stamp.box.y0 * STAMP, STAMP);
  const chartTop = 36 + (stamp.box.y1 - stamp.box.y0) * STAMP + 28;
  if (copy.grid?.length) {
    const rows = Math.ceil(copy.grid.length / 3);
    const rowH = 96;
    const gridTop = bottom - rows * rowH + 8;
    i.chart(b, { x: right, y: chartTop, w: rightW, h: gridTop - 28 - chartTop });
    grid(b, copy.grid, { y: gridTop, rowH, x: right, width: rightW, valueSize: 44, labelSize: 18 });
    return;
  }
  if (i.strip) {
    // A proportion strip keeps its own height, centred in the column.
    const h = chartHeight(b, i.chart, right, rightW);
    i.chart(b, { x: right, y: chartTop + Math.max(0, (bottom - chartTop - h) / 2), w: rightW, h });
    return;
  }
  i.chart(b, { x: right, y: chartTop, w: rightW, h: bottom - chartTop });
}
