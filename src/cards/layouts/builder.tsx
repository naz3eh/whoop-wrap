import type { ReactNode } from "react";
import { APP_NAME } from "@/config/brand";
import type { TintedArt } from "@/art/tint";
import type { CardColors } from "@/design/palette";
import { fitLines, fitNumber, truncate, type Measure } from "../fit";
import type { LoadedFonts } from "../fonts";
import type { FontKey } from "../metrics";
import { capHeight } from "../metrics";
import { Rect, Text } from "../primitives";

// Every element of a redesigned card goes through a Builder. Text is placed by baseline and its
// box is recorded from the font's glyph bounds, so `verify:layout` can check that no two text
// boxes touch and that none leaves the margins.

export const W = 1080;
export const H = 1920;
export const M = 72;
const STORY_W = W;
const STORY_H = H;
const STORY_M = M;
/** Smallest allowed gap between two text boxes. */
export const MIN_GAP = 16;

export interface TextBox {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** The card's hero. Art may never cover a hero that is a number. */
  hero?: boolean;
  /** An axis tick (22:00, J F M): a scale mark, left out of the say-each-number-once check. */
  axis?: boolean;
  /** The headline. The empty-space check measures the content area under it. */
  head?: boolean;
}

/** The inked part of a placed illustration. */
export interface ArtBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextSpec {
  text: string;
  baseline: number;
  font: FontKey;
  size: number;
  color: string;
  tracking?: number;
  /** Left edge, or right edge measured from the canvas's right side, or centre. */
  x?: number;
  right?: number;
  center?: number;
  /** False for the lines of a paragraph, which is recorded once as a whole. */
  record?: boolean;
  hero?: boolean;
  axis?: boolean;
  head?: boolean;
}

export class Builder {
  readonly els: ReactNode[] = [];
  readonly boxes: TextBox[] = [];
  readonly art: ArtBox[] = [];
  /** Marks of data (bars, lines, cells) placed by charts. Art may never cover one. */
  readonly data: ArtBox[] = [];
  /** Areas that count as filled for the empty-space check but that art may sit inside (a gauge's ring). */
  readonly fill: ArtBox[] = [];
  /** Monday of the week a weekly chart drew in the highlight, for tests. */
  highlightWeek: string | null = null;
  /** Each month letter on a time axis, with the x range of its own month's columns or point. */
  readonly monthSpans: { label: string; x: number; w: number; from: number; to: number }[] = [];
  /** True while a chart draws: its rects and svgs are recorded as data. */
  inChart = false;
  private k = 0;

  /** Canvas width, height and margin: the story size unless a wide layout passes its own. */
  readonly W: number;
  readonly H: number;
  readonly M: number;

  constructor(
    readonly fonts: Pick<LoadedFonts, "measure" | "vbounds">,
    readonly c: CardColors,
    size: { W: number; H: number; M: number } = { W, H, M },
  ) {
    this.W = size.W;
    this.H = size.H;
    this.M = size.M;
  }

  get measure(): Measure {
    return this.fonts.measure;
  }

  key(prefix = "e"): string {
    return `${prefix}${this.k++}`;
  }

  add(el: ReactNode) {
    this.els.push(el);
  }

  /** Advance width of the text as drawn. */
  width(text: string, font: FontKey, size: number, tracking = 0): number {
    // Tracking is added after every glyph, including the last; the box excludes the last one.
    return this.measure(text, font, size, tracking) - tracking * size;
  }

  text(t: TextSpec): TextBox {
    const w = this.width(t.text, t.font, t.size, t.tracking);
    const left = t.center !== undefined ? t.center - w / 2 : t.right !== undefined ? this.W - t.right - w : (t.x ?? 0);
    const vb = this.fonts.vbounds(t.text, t.font, t.size);
    const box: TextBox = { text: t.text, x: left, y: t.baseline - vb.top, w, h: vb.top + vb.bottom, ...(t.hero ? { hero: true } : {}), ...(t.axis ? { axis: true } : {}), ...(t.head ? { head: true } : {}) };
    if (t.record !== false) this.boxes.push(box);
    // Centred text is drawn left-aligned at the computed edge, so the box and the pixels agree.
    this.els.push(<Text key={this.key("t")} text={t.text} x={left} baseline={t.baseline} font={t.font} size={t.size} color={t.color} tracking={t.tracking} />);
    return box;
  }

  /** Wraps text into at most `maxLines` lines and places them. Returns the last baseline. */
  lines(o: { text: string; x: number; baseline: number; width: number; font: FontKey; size: number; color: string; maxLines: number; lineHeight?: number; tracking?: number; head?: boolean }) {
    const ls = fitLines(this.measure, o.text, o.font, o.size, o.width, o.maxLines, o.tracking ?? 0);
    const lh = o.lineHeight ?? Math.round(o.size * 1.18);
    const placed = ls.map((l, i) => this.text({ text: l, x: o.x, baseline: o.baseline + i * lh, font: o.font, size: o.size, color: o.color, tracking: o.tracking, record: false }));
    // One paragraph is one text element: its box is the union of its lines.
    if (placed.length) {
      const x1 = Math.min(...placed.map((p) => p.x));
      const y1 = Math.min(...placed.map((p) => p.y));
      const x2 = Math.max(...placed.map((p) => p.x + p.w));
      const y2 = Math.max(...placed.map((p) => p.y + p.h));
      this.boxes.push({ text: ls.join(" "), x: x1, y: y1, w: x2 - x1, h: y2 - y1, ...(o.head ? { head: true } : {}) });
    }
    return o.baseline + (ls.length - 1) * lh;
  }

  /** Baseline for a line of `font` at `size` set `gap` px under a placed box's lowest ink. */
  below(box: TextBox, font: FontKey, size: number, gap = 22) {
    return box.y + box.h + gap + this.fonts.vbounds("H", font, size).top;
  }

  /** How far the ink of `text` reaches under its baseline. */
  descent(text: string, font: FontKey, size: number) {
    return this.fonts.vbounds(text, font, size).bottom;
  }

  fit(text: string, font: FontKey, maxWidth: number, maxSize: number, tracking = 0, minSize = 20) {
    return fitNumber(this.measure, text, font, maxWidth, maxSize, tracking, minSize);
  }

  truncate(text: string, font: FontKey, size: number, maxWidth: number, tracking = 0) {
    return truncate(this.measure, text, font, size, maxWidth, tracking);
  }

  rect(x: number, y: number, w: number, h: number, fill: string, r = 0) {
    if (this.inChart && w > 0 && h > 0) this.data.push({ x, y, w, h });
    this.els.push(<Rect key={this.key("r")} x={x} y={y} w={w} h={h} r={r} fill={fill} />);
  }

  image(art: TintedArt, x: number, y: number, size: number) {
    const { x0, y0, x1, y1 } = art.box;
    if (x1 > x0) this.art.push({ x: x + x0 * size, y: y + y0 * size, w: (x1 - x0) * size, h: (y1 - y0) * size });
    // eslint-disable-next-line @next/next/no-img-element
    this.els.push(<img key={this.key("i")} src={art.src} width={size} height={size} alt="" style={{ position: "absolute", left: x, top: y, width: size, height: size }} />);
  }

  /** `data` records the drawing as data: true for its whole box, a box for a tighter extent, false for none. */
  svg(x: number, y: number, w: number, h: number, children: ReactNode, data: boolean | "fill" | ArtBox = true) {
    if (this.inChart && data === "fill") this.fill.push({ x, y, w, h });
    else if (this.inChart && data !== false) this.data.push(data === true ? { x, y, w, h } : (data as ArtBox));
    this.els.push(
      <svg key={this.key("s")} width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: x, top: y }}>
        {children}
      </svg>,
    );
  }

  render(): ReactNode {
    return <div style={{ width: this.W, height: this.H, display: "flex", position: "relative", backgroundColor: this.c.ground, overflow: "hidden" }}>{this.els}</div>;
  }
}

export interface Frame {
  year: number;
  index: number;
  total: number;
  host: string;
  /** "Jan 1 – Dec 5, 2026". */
  range: string;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Header row: tracked YEAR WRAP 2026 left, NN/MM right. */
export function header(b: Builder, f: Frame) {
  b.text({ text: `${APP_NAME} ${f.year}`.toUpperCase(), x: M, baseline: 112, font: "B", size: 26, color: b.c.fg, tracking: 0.14 });
  b.text({ text: `${pad2(f.index)}/${pad2(f.total)}`, right: M, baseline: 112, font: "B", size: 26, color: b.c.fg, tracking: 0.08 });
}

/** Thin rule, then the host and the date range, set small. */
export function footer(b: Builder, f: Frame) {
  const size = 26;
  const rangeW = b.width(f.range, "M", size);
  const host = b.truncate(f.host, "B", size, W - 2 * M - rangeW - 40);
  b.rect(M, 1764, W - 2 * M, 2, b.c.rule);
  b.text({ text: host, x: M, baseline: 1830, font: "B", size, color: b.c.fg });
  b.text({ text: f.range, right: M, baseline: 1830, font: "M", size, color: b.c.muted });
}

/** Equal-width strip of up to three stats with a fixed 24 px gap. Numbers share one size. */
export function strip(b: Builder, items: { value: string; label: string }[], o: { x: number; width: number; baseline: number; maxSize: number; labelSize?: number; vertical?: boolean; rowGap?: number; centerSingle?: boolean }) {
  if (!items.length) return o.baseline;
  if (o.centerSingle && items.length === 1 && !o.vertical) {
    // One stat on its own sits centred under what is above it, not in a third of the row.
    const [it] = items;
    const ls = o.labelSize ?? 28;
    const size = b.fit(it.value, "S", o.width * 0.6, o.maxSize);
    const cx = o.x + o.width / 2;
    const v = b.text({ text: it.value, center: cx, baseline: o.baseline, font: "S", size, color: b.c.fg });
    const lb = b.below(v, "B", ls, 20);
    b.text({ text: b.truncate(it.label, "B", ls, o.width), center: cx, baseline: lb, font: "B", size: ls, color: b.c.muted });
    return lb;
  }
  const labelSize = o.labelSize ?? 28;
  if (o.vertical) {
    // Each row starts a fixed distance under the previous row's last label line.
    const size = Math.min(...items.map((i) => b.fit(i.value, "S", o.width, o.maxSize)));
    let base = o.baseline;
    let last = base;
    for (const i of items) {
      const v = b.text({ text: i.value, x: o.x, baseline: base, font: "S", size, color: b.c.fg });
      last = b.lines({ text: i.label, x: o.x, baseline: b.below(v, "B", labelSize, 20), width: o.width, font: "B", size: labelSize, color: b.c.muted, maxLines: 2, lineHeight: Math.round(labelSize * 1.25) });
      base = last + 64 + capHeight("S", size);
    }
    return last;
  }
  const gap = 24;
  const col = (o.width - gap * (items.length - 1)) / items.length;
  // Numbers fill at most 85 percent of their column, so neighbours never look joined.
  const size = Math.min(...items.map((i) => b.fit(i.value, "S", col * 0.85, o.maxSize)));
  let last = o.baseline;
  // Labels share one baseline under the deepest value.
  const deepest = Math.max(...items.map((i) => b.descent(i.value, "S", size)));
  const labelBase = o.baseline + deepest + 20 + capHeight("B", labelSize);
  items.forEach((i, n) => {
    const x = o.x + n * (col + gap);
    b.text({ text: i.value, x, baseline: o.baseline, font: "S", size, color: b.c.fg });
    last = Math.max(last, b.lines({ text: i.label, x, baseline: labelBase, width: col, font: "B", size: labelSize, color: b.c.muted, maxLines: 2, lineHeight: Math.round(labelSize * 1.25) }));
  });
  return last;
}

/** Ledger table: hairline rules, labels left, numbers right-aligned. Returns the bottom edge. */
export function table(b: Builder, rows: { value: string; label: string }[], o: { y: number; bottom: number; maxRowH?: number }) {
  if (!rows.length) return o.y;
  // Rows share the height they are given, up to maxRowH each; numbers stay at the usual size.
  const rowH = Math.min(o.maxRowH ?? 132, (o.bottom - o.y) / rows.length);
  const valueSize = Math.min(...rows.map((r) => b.fit(r.value, "S", 360, Math.round(Math.min(rowH, 132) * 0.62))));
  rows.forEach((r, i) => {
    const top = o.y + i * rowH;
    // A ledger row, rule to rule, is one block of content for the dead-space check.
    b.fill.push({ x: M, y: top, w: W - 2 * M, h: rowH });
    b.rect(M, top, W - 2 * M, 2, b.c.rule);
    const base = top + rowH / 2 + capHeight("S", valueSize) / 2;
    const vw = b.width(r.value, "S", valueSize);
    b.text({ text: r.value, right: M, baseline: base, font: "S", size: valueSize, color: b.c.fg });
    b.lines({ text: r.label, x: M, baseline: base - (r.label.length > 34 ? 18 : 0), width: W - 2 * M - vw - 48, font: "B", size: 32, color: b.c.fg, maxLines: 2, lineHeight: 38 });
  });
  b.rect(M, o.y + rows.length * rowH, W - 2 * M, 2, b.c.rule);
  return o.y + rows.length * rowH;
}

/** Equal three-column grid of up to six stats, 24 px gutters. */
export function grid(b: Builder, items: { value: string; label: string }[], o: { y: number; rowH: number; x?: number; width?: number; valueSize?: number; labelSize?: number }) {
  const gap = 24;
  const x0 = o.x ?? M;
  const col = ((o.width ?? W - 2 * M) - 2 * gap) / 3;
  const ls = o.labelSize ?? 28;
  const size = Math.min(...items.map((i) => b.fit(i.value, "S", col * 0.92, o.valueSize ?? 92)));
  items.forEach((it, n) => {
    const x = x0 + (n % 3) * (col + gap);
    const base = o.y + Math.floor(n / 3) * o.rowH + capHeight("S", size);
    const v = b.text({ text: it.value, x, baseline: base, font: "S", size, color: b.c.fg });
    b.lines({ text: it.label, x, baseline: b.below(v, "B", ls, Math.max(20, Math.round(ls * 0.6))), width: col, font: "B", size: ls, color: b.c.muted, maxLines: 2, lineHeight: Math.round(ls * 1.22) });
  });
}

/** A footnote, one or two lines, set small. */
export function foot(b: Builder, text: string | null, o: { x?: number; width?: number; baseline?: number; maxLines?: number } = {}) {
  if (!text) return;
  // The last line sits on the given baseline; a second line pushes the first one up.
  const width = o.width ?? W - 2 * M;
  const max = o.maxLines ?? 2;
  const n = fitLines(b.measure, text, "M", 28, width, max).length;
  b.lines({ text, x: o.x ?? M, baseline: (o.baseline ?? 1714) - (n - 1) * 34, width, font: "M", size: 28, color: b.c.fg, maxLines: max, lineHeight: 34 });
}

const overlap = (a: ArtBox, b: ArtBox) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0;

/**
 * The height a chart really uses at a given width: a dry run into a throwaway builder, measured
 * to the lowest text box or mark. For charts whose height does not depend on their box (the
 * proportion strips and their labels).
 */
export function chartHeight(b: Builder, chart: (b: Builder, box: { x: number; y: number; w: number; h: number }) => void, x: number, w: number): number {
  const tmp = new Builder(b.fonts, b.c, { W: b.W, H: b.H, M: b.M });
  chart(tmp, { x, y: 0, w, h: 400 });
  return Math.max(0, ...[...tmp.boxes, ...tmp.data].map((r) => r.y + r.h));
}

/** Top of the footer rule: the content area ends 24 px above it. */
export const CONTENT_BOTTOM = 1764 - 24;
/** Share of the content area under the headline that may stay empty. */
export const MAX_EMPTY = 0.3;
/** A band at least this tall with nothing in it, across the whole card, counts as dead space. */
export const DEAD_BAND = 100;

/**
 * Share of the height between the headline and the footer taken by dead bands: horizontal strips
 * at least DEAD_BAND tall that no text, data or art reaches. Ordinary spacing between lines and
 * blocks does not count.
 */
export function emptyShare(boxes: TextBox[], data: ArtBox[], art: ArtBox[]): number {
  const head = boxes.find((b) => b.head);
  const top = head ? head.y + head.h : 150;
  const spans = [...boxes.filter((b) => !b.head), ...data, ...art]
    .map((b) => [Math.max(top, b.y), Math.min(CONTENT_BOTTOM, b.y + b.h)] as const)
    .filter(([a, z]) => z > a)
    .sort((p, q) => p[0] - q[0]);
  let dead = 0;
  let end = top;
  for (const [a, z] of spans) {
    if (a - end >= DEAD_BAND) dead += a - end;
    end = Math.max(end, z);
  }
  if (CONTENT_BOTTOM - end >= DEAD_BAND) dead += CONTENT_BOTTOM - end;
  return dead / Math.max(1, CONTENT_BOTTOM - top);
}

/**
 * Text boxes that overlap or sit closer than MIN_GAP, boxes outside the margins, art whose inked
 * part covers any text or any data mark, and a content area that is more than MAX_EMPTY empty.
 */
export function layoutProblems(boxes: TextBox[], art: ArtBox[] = [], data: ArtBox[] = [], o: { fill?: ArtBox[]; checkEmpty?: boolean; size?: { W: number; H: number; M: number; MY?: number } } = {}): string[] {
  const out: string[] = [];
  const { W, H, M } = o.size ?? { W: STORY_W, H: STORY_H, M: STORY_M };
  // Vertical margin: the same as the side margin on a story; the wide sizes set their own.
  const MY = o.size?.MY ?? M;
  for (const a of art) {
    for (const t of boxes) if (overlap(a, t)) out.push(`art covers the text "${t.text}"`);
    const hits = data.filter((d) => overlap(a, d)).length;
    if (hits) out.push(`art covers ${hits} data mark${hits === 1 ? "" : "s"} (${Math.round(a.x)},${Math.round(a.y)} ${Math.round(a.w)}x${Math.round(a.h)})`);
  }
  const gap = (a: TextBox, b: TextBox) => {
    const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
    const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
    return Math.max(dx, dy);
  };
  for (const a of boxes) {
    if (a.x < M - 0.5 || a.x + a.w > W - M + 0.5 || a.y < MY - 0.5 || a.y + a.h > H - MY + 0.5) out.push(`"${a.text}" leaves the ${M} px margins (${Math.round(a.x)},${Math.round(a.y)} ${Math.round(a.w)}x${Math.round(a.h)})`);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const g = gap(boxes[i], boxes[j]);
      if (g < MIN_GAP) out.push(`"${boxes[i].text}" and "${boxes[j].text}" are ${g.toFixed(1)} px apart`);
    }
  }
  const empty = emptyShare(boxes, [...data, ...(o.fill ?? [])], art);
  if (o.checkEmpty !== false && empty > MAX_EMPTY) out.push(`${Math.round(empty * 100)}% of the content area under the headline is empty`);
  return out;
}
