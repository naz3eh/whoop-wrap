import { mixHex } from "@/design/color";
import { PALETTE, RECOVERY_BANDS } from "@/design/palette";
import { heartPeak, vitalsLead, type DeckCopy } from "@/lib/copy/deck";
import type { WrapStats } from "@/lib/stats/schema";
import { addDays, daysBetween, MONTH_LETTER, MONTH_SHORT, weekdayIndex } from "@/lib/stats/time";
import { M, W, type Builder } from "../layouts/builder";
import { capHeight } from "../metrics";
import { arcPath, DIAL_BAND_GAP, dialGeom } from "../layouts/dial";
import { WIDE_RIGHT } from "../layouts/wide";
import type { Box, ChartFn } from "../layouts/types";

// The charts of the training-first cards. Each draws inside the box its layout hands over and
// works in a wide box (poster, ledger, bleed) and a tall one (split). Charts use the ground, the
// text colour and the card's accent; the recovery grid is the only chart with band colours.

const LABEL = 26;
const tall = (box: Box) => box.h > box.w * 1.3;

// ---------------------------------------------------------------- shared pieces

interface Segment {
  value: number;
  fill: string;
  /** Up to two lines under the segment: the first in the text colour, the second muted. */
  lines: string[];
  dashed?: boolean;
}

/** Height of every proportion strip (a single stacked bar). */
export const STRIP_H = 24;

/**
 * One horizontal stacked bar, STRIP_H tall, with labels directly under their own segments. A
 * label too wide for its segment goes on the first row below where it fits, joined to its
 * segment by a thin leader line that crosses no other label. No segment goes unlabelled.
 */
function labelledBar(b: Builder, box: Box, segs: Segment[], o: { barH?: number; slack?: number; slots?: boolean } = {}) {
  const sum = segs.reduce((a, s) => a + Math.max(0, s.value), 0);
  if (sum <= 0) return;
  const barH = Math.min(o.barH ?? STRIP_H, STRIP_H);
  if (o.slots) return slottedBar(b, box, segs, barH);
  const slack = o.slack ?? 28;
  const end = box.x + box.w;
  // Pass one: segment extents, and which labels fit under their own segment.
  let x = box.x;
  let lastRight = -Infinity;
  const placed: { x: number; w: number; s: Segment; lx: number | null; lw: number }[] = [];
  for (const s of segs) {
    const w = (Math.max(0, s.value) / sum) * box.w;
    if (w <= 0) continue;
    const lw = s.lines.length ? Math.max(...s.lines.map((l) => b.width(l, "B", LABEL))) : 0;
    const lx = Math.max(x, lastRight + 20);
    const fits = s.lines.length > 0 && lx + lw <= Math.min(end, x + w + slack);
    if (fits) lastRight = lx + lw;
    placed.push({ x, w, s, lx: fits ? lx : null, lw });
    x += w;
  }
  const row1 = box.y + barH + 40;
  const rows1 = Math.max(1, ...placed.filter((p) => p.lx !== null).map((p) => p.s.lines.length));
  // Labels already set: their row and x range. Later labels and their leaders keep clear of them.
  const taken: { row: number; x0: number; x1: number; lines: number }[] = [];
  for (const p of placed) {
    b.rect(p.x, box.y, Math.max(3, p.w - 5), barH, p.s.fill, barH / 2);
    if (p.lx === null) continue;
    p.s.lines.forEach((l, i) => b.text({ text: l, x: p.lx!, baseline: row1 + i * 46, font: "B", size: LABEL, color: i === 0 ? b.c.fg : b.c.muted }));
    taken.push({ row: 0, x0: p.lx, x1: p.lx + p.lw, lines: p.s.lines.length });
  }
  const later = placed.filter((p) => p.lx === null && p.s.lines.length);
  if (!later.length) return;
  // Further rows, each as tall as two label lines.
  const rowBase = (k: number) => (k === 0 ? row1 : row1 + (rows1 - 1) * 46 + 74 + (k - 1) * (46 + 74));
  const y0 = box.y + barH + 6;
  const leaders: { cx: number; tx: number; y1: number }[] = [];
  const drawn: { p: (typeof placed)[number]; center: number; lx: number; k: number }[] = [];
  for (const p of later) {
    const center = p.x + Math.max(3, p.w - 5) / 2;
    const want = Math.max(box.x, Math.min(end - p.lw, center - p.lw / 2));
    const leaderX = (lx: number) => Math.max(lx + 8, Math.min(lx + p.lw - 8, center));
    // Where the leader to a label at (lx, row k) passes through another label's band.
    const crosses = (lx: number, k: number, r: (typeof taken)[number]) => {
      const y1 = rowBase(k) - LABEL - 4;
      const tx = leaderX(lx);
      const at = (y: number) => center + ((tx - center) * (y - y0)) / Math.max(1, y1 - y0);
      const top = rowBase(r.row) - LABEL - 2;
      const bottom = rowBase(r.row) + (r.lines - 1) * 46 + 8;
      if (bottom < y0 || top > y1) return false;
      const xa = at(Math.max(top, y0));
      const xb = at(Math.min(bottom, y1));
      return Math.max(xa, xb) >= r.x0 - 8 && Math.min(xa, xb) <= r.x1 + 8;
    };
    // Whether the leader to (lx, row k) crosses a leader already drawn. Both start on the bar's
    // underside, so they cross when their order there differs from their order lower down.
    const crossesLeader = (lx: number, k: number) => {
      const tx = leaderX(lx);
      const y1 = rowBase(k) - LABEL - 4;
      return leaders.some((l) => {
        const y = Math.min(y1, l.y1);
        const a = center + ((tx - center) * (y - y0)) / Math.max(1, y1 - y0);
        const c = l.cx + ((l.tx - l.cx) * (y - y0)) / Math.max(1, l.y1 - y0);
        return Math.sign(center - l.cx) !== Math.sign(a - c);
      });
    };
    // In each row from the first overflow row down, the free position nearest the segment. First
    // with no leader crossing another; if no row of the first four allows that, crossings are let go.
    // As a last resort a leader may pass behind a label; a label is never dropped.
    const find = (level: 0 | 1 | 2): [number, number] | null => {
      const strict = level === 0;
      for (let k = 1; k <= (strict ? 4 : 6); k++) {
        const row = taken.filter((r) => r.row === k);
        const above = taken.filter((r) => r.row < k);
        const options = [want, ...row.flatMap((r) => [r.x0 - 24 - p.lw, r.x1 + 24]), ...above.flatMap((r) => [r.x1 + 10, r.x0 - 10 - p.lw])]
          .filter((x) => x >= box.x && x + p.lw <= end)
          .filter((x) => !row.some((r) => x < r.x1 + 24 && x + p.lw > r.x0 - 24))
          .filter((x) => level === 2 || (!above.some((r) => crosses(x, k, r)) && !(strict && crossesLeader(x, k))))
          .sort((u, v) => Math.abs(u - want) - Math.abs(v - want));
        if (options.length) return [options[0], k];
      }
      return null;
    };
    const spot = find(0) ?? find(1) ?? find(2);
    if (!spot) throw new Error(`no room for the label "${p.s.lines[0]}"`);
    const [lx, k] = spot;
    taken.push({ row: k, x0: lx, x1: lx + p.lw, lines: p.s.lines.length });
    leaders.push({ cx: center, tx: leaderX(lx), y1: rowBase(k) - LABEL - 4 });
    drawn.push({ p, center, lx, k });
  }
  // Labels that share a row read in the order of their segments, so their leaders never cross:
  // a row set out of order is packed again, left to right, in segment order.
  for (const k of new Set(drawn.map((d) => d.k))) {
    const row = drawn.filter((d) => d.k === k).sort((u, v) => u.lx - v.lx);
    if (row.every((d, i) => i === 0 || row[i - 1].center <= d.center)) continue;
    const byCenter = [...row].sort((u, v) => u.center - v.center);
    const span = byCenter.reduce((a, d) => a + d.p.lw, 0) + 24 * (byCenter.length - 1);
    // Centred under its segments, as far as the bar's ends allow.
    const mid = byCenter.reduce((a, d) => a + d.center, 0) / byCenter.length;
    let x = Math.max(box.x, Math.min(end - span, mid - span / 2));
    for (const d of byCenter) {
      d.lx = x;
      x += d.p.lw + 24;
    }
  }
  for (const { p, center, lx, k } of drawn) {
    const tx = Math.max(lx + 8, Math.min(lx + p.lw - 8, center));
    const base = rowBase(k);
    const y1 = base - LABEL - 4;
    const left = Math.min(center, tx) - 2;
    b.svg(left, y0, Math.abs(tx - center) + 4, y1 - y0, [<path key="l" d={`M ${center - left} 0 L ${tx - left} ${y1 - y0}`} stroke={b.c.muted} strokeWidth={2} fill="none" />]);
    p.s.lines.forEach((l, i) => b.text({ text: l, x: lx, baseline: base + i * 46, font: "B", size: LABEL, color: i === 0 ? b.c.fg : b.c.muted }));
  }
}

/**
 * A stacked bar whose labels sit in equal slots on one row, each joined to its segment by a
 * leader line. For narrow boxes (the wide card sizes), where labels under their own segments
 * would not fit, so every segment keeps its label.
 */
function slottedBar(b: Builder, box: Box, segs: Segment[], barH: number) {
  const sum = segs.reduce((a, s) => a + Math.max(0, s.value), 0);
  const shown = segs.filter((s) => s.value > 0);
  const slot = box.w / shown.length;
  const size = Math.min(LABEL, ...shown.map((s) => (s.lines[0] ? (LABEL * (slot - 22)) / Math.max(1, b.width(s.lines[0], "B", LABEL)) : LABEL)));
  const base = box.y + barH + 34 + size;
  let x = box.x;
  let k = 0;
  for (const s of segs) {
    const w = (Math.max(0, s.value) / sum) * box.w;
    if (w <= 0) continue;
    b.rect(x, box.y, Math.max(3, w - 5), barH, s.fill, Math.min(barH / 2, 14));
    if (s.lines[0]) {
      const lw = b.width(s.lines[0], "B", size);
      const lx = box.x + k * slot + (slot - lw) / 2;
      const center = x + Math.max(3, w - 5) / 2;
      const tx = lx + lw / 2;
      const y0 = box.y + barH + 4;
      const y1 = base - size - 6;
      const left = Math.min(center, tx) - 2;
      b.svg(left, y0, Math.abs(tx - center) + 4, Math.max(1, y1 - y0), [<path key="l" d={`M ${center - left} 0 L ${tx - left} ${Math.max(1, y1 - y0)}`} stroke={b.c.muted} strokeWidth={2} fill="none" />]);
      b.text({ text: s.lines[0], x: lx, baseline: base, font: "B", size, color: b.c.fg });
    }
    x += w;
    k += 1;
  }
}

/** Monday on or before the date. */
const monday = (d: string) => addDays(d, -weekdayIndex(d));

/** One slot per week of the wrap window, Monday first, with the value for that week or null. */
function weekSlots<T extends { weekStart: string }>(s: WrapStats, entries: T[], v: (e: T) => number) {
  const first = monday(s.meta.windowStart);
  const n = Math.floor(daysBetween(first, s.meta.windowEnd) / 7) + 1;
  const out: (number | null)[] = Array.from({ length: n }, () => null);
  for (const e of entries) {
    const i = Math.round(daysBetween(first, e.weekStart) / 7);
    if (i >= 0 && i < n) out[i] = (out[i] ?? 0) + v(e);
  }
  return { first, values: out };
}

/** Week index where each month of the window starts, for the axis. */
function monthTicks(s: WrapStats, first: string, n: number) {
  const ticks: { i: number; label: string }[] = [];
  for (let m = 0; m < 12; m++) {
    const d = `${s.meta.year}-${String(m + 1).padStart(2, "0")}-01`;
    if (d < s.meta.windowStart.slice(0, 8) + "01" || d > s.meta.windowEnd) continue;
    const i = Math.floor(daysBetween(first, d) / 7);
    if (i >= 0 && i < n) ticks.push({ i, label: MONTH_LETTER[m] });
  }
  return ticks;
}

/**
 * Columns for a series: vertical columns along a baseline in a wide box, horizontal bars down a
 * tall one. `hi` is drawn in the accent, `outline` entries as outlines only. Ticks are axis marks.
 */
function columns(b: Builder, box: Box, values: (number | null)[], o: { hi?: number | null; outline?: boolean[]; ticks?: { i: number; label: string }[]; color?: string }) {
  const max = Math.max(0, ...values.map((v) => v ?? 0));
  if (max <= 0) return;
  const n = values.length;
  // When the accent is the text colour (ink on teal), the other columns step back instead.
  const same = b.c.accent.toLowerCase() === (o.color ?? b.c.fg).toLowerCase();
  const color = o.hi !== null && o.hi !== undefined && same ? mixHex(b.c.fg, b.c.ground, 0.42) : (o.color ?? b.c.fg);
  const hiColor = same ? b.c.fg : b.c.accent;
  if (tall(box)) {
    const left = box.x + 70;
    const width = box.x + box.w - left;
    const pitch = box.h / n;
    const bar = Math.max(4, Math.min(pitch - 6, 64));
    values.forEach((v, i) => {
      if (!v) return;
      const w = Math.max(4, (v / max) * width);
      const y = box.y + i * pitch + (pitch - bar) / 2;
      if (o.outline?.[i]) b.svg(left, y, w, bar, [<rect key="o" x={2} y={2} width={Math.max(0, w - 4)} height={Math.max(0, bar - 4)} fill="none" stroke={color} strokeWidth={4} strokeDasharray="10 7" />]);
      else b.rect(left, y, w, bar, i === o.hi ? hiColor : color, Math.min(6, bar / 2));
    });
    for (const t of o.ticks ?? []) b.text({ text: t.label, x: box.x, baseline: box.y + t.i * pitch + pitch / 2 + 9, font: "B", size: LABEL, color: b.c.muted, axis: true });
    return;
  }
  const bottom = box.y + box.h - (o.ticks?.length ? 48 : 0);
  const height = bottom - box.y;
  const pitch = box.w / n;
  const col = Math.max(3, Math.min(pitch - Math.max(2, pitch * 0.22), 70));
  values.forEach((v, i) => {
    if (!v) return;
    const h = Math.max(4, (v / max) * height);
    const x = box.x + i * pitch + (pitch - col) / 2;
    if (o.outline?.[i]) b.svg(x, bottom - h, col, h, [<rect key="o" x={2} y={2} width={Math.max(0, col - 4)} height={Math.max(0, h - 4)} fill="none" stroke={color} strokeWidth={4} strokeDasharray="10 7" />]);
    else b.rect(x, bottom - h, col, h, i === o.hi ? hiColor : color, Math.min(4, col / 2));
  });
  b.rect(box.x, bottom, box.w, 2, b.c.rule);
  // All twelve letters, each at the first column of its month. Only the last letter can meet the
  // box's right edge; it steps back just far enough to stay inside.
  let last = -Infinity;
  const ticks = o.ticks ?? [];
  ticks.forEach((t, k) => {
    const lw = b.width(t.label, "B", LABEL);
    const x = Math.max(last + 12, Math.min(box.x + t.i * pitch + (pitch - col) / 2, box.x + box.w - lw));
    b.text({ text: t.label, x, baseline: bottom + 38, font: "B", size: LABEL, color: b.c.muted, axis: true });
    b.monthSpans.push({ label: t.label, x, w: lw, from: box.x + t.i * pitch, to: box.x + (ticks[k + 1]?.i ?? n) * pitch });
    last = x + lw;
  });
}

const argMax = (xs: (number | null)[]) => {
  let at: number | null = null;
  xs.forEach((v, i) => {
    if (v !== null && (at === null || v > (xs[at] ?? -Infinity))) at = i;
  });
  return at;
};

/** Index of the week slot that holds a date. */
const weekOf = (s: WrapStats, date: string | null | undefined) => (date ? Math.round(daysBetween(monday(s.meta.windowStart), monday(date)) / 7) : null);

/**
 * A weekly series with month ticks. The highlighted column is the week the card's text names
 * (`hiDate` falls in it); with no date given, the week with the most.
 */
function weekly<T extends { weekStart: string }>(s: WrapStats, entries: T[], v: (e: T) => number, hiDate?: string | null): ChartFn {
  return (b, box) => {
    const { first, values } = weekSlots(s, entries, v);
    const hi = hiDate !== undefined ? weekOf(s, hiDate) : argMax(values);
    b.highlightWeek = hi !== null && values[hi] ? addDays(first, hi * 7) : null;
    columns(b, box, values, { hi, ticks: monthTicks(s, first, values.length) });
  };
}

// ---------------------------------------------------------------- gauges

const polar = (cx: number, cy: number, r: number, deg: number) => ({ x: cx + r * Math.cos((deg * Math.PI) / 180), y: cy + r * Math.sin((deg * Math.PI) / 180) });

/** Puts a label just outside the arc at the given angle, inside the margins and clear of the ring. */
function gaugeLabel(b: Builder, box: Box, text: string, deg: number) {
  const DIAL = dialGeom(box);
  const { r, stroke } = DIAL;
  const cos = Math.cos((deg * Math.PI) / 180);
  const sin = Math.sin((deg * Math.PI) / 180);
  const p = polar(DIAL.cx, DIAL.cy, r + stroke / 2 + 30, deg);
  const w = b.width(text, "B", 30);
  const x = Math.max(b.M, Math.min(b.W - b.M - w, cos > 0.2 ? p.x : cos < -0.2 ? p.x - w : p.x - w / 2));
  const outer = r + stroke / 2 + 18;
  const dx = Math.max(0, x - DIAL.cx, DIAL.cx - (x + w));
  const clearTop = dx < outer ? DIAL.cy - Math.sqrt(outer * outer - dx * dx) - 10 : Infinity;
  const base = Math.min(sin < -0.2 ? p.y : p.y + 24, clearTop);
  b.text({ text, x, baseline: base, font: "B", size: 30, color: b.c.fg });
}

interface GaugeTick {
  value: number;
  label: string | null;
}

/** A 270 degree arc from 0 to `max`, filled to `value`, with ticks. Track in the accent, fill in the text colour. */
function gauge(b: Builder, box: Box, value: number, max: number, ticks: GaugeTick[]) {
  const { r, stroke, start, sweep, cx, cy } = dialGeom(box);
  const lx = cx - box.x;
  const ly = cy - box.y;
  const angle = (v: number) => start + (sweep * Math.max(0, Math.min(max, v))) / max;
  const paths = [
    <path key="track" d={arcPath(r, start, start + sweep, lx, ly)} stroke={b.c.accent} strokeWidth={stroke} fill="none" strokeLinecap="round" />,
    <path key="fill" d={arcPath(r, start, Math.max(start + 0.5, angle(value)), lx, ly)} stroke={b.c.fg} strokeWidth={stroke} fill="none" strokeLinecap="round" />,
  ];
  ticks.forEach((t, i) => {
    const a = polar(lx, ly, r - stroke / 2 - 16, angle(t.value));
    const z = polar(lx, ly, r + stroke / 2 + 16, angle(t.value));
    paths.push(<line key={`t${i}`} x1={a.x} y1={a.y} x2={z.x} y2={z.y} stroke={b.c.accent} strokeWidth={12} strokeLinecap="round" />);
  });
  // The ring is drawn around the dial's open centre, so its square box is not a data area.
  b.svg(box.x, box.y, box.w, box.h, paths, "fill");
  for (const t of ticks) if (t.label) gaugeLabel(b, box, t.label, angle(t.value));
}

/** hardest and strainday: 0 to 21, a tick at the average; hardest adds a zone bar under the dial. */
export function strainGauge(s: WrapStats, c: DeckCopy, kind: "workout" | "day"): ChartFn {
  return (b, box) => {
    const value = kind === "workout" ? s.training.hardest!.strain : s.strain.peak!.strain;
    const avg = kind === "workout" ? s.training.totals.avgStrain : s.strain.avg;
    gauge(b, box, value, 21, avg !== null && c.chart.avg ? [{ value: avg, label: c.chart.avg }] : []);
    if (kind !== "workout") return;
    const zones = s.training.hardest!.zoneMinutes;
    const segs = zones.map((m, z): Segment => ({ value: m, fill: mixHex(b.c.fg, b.c.ground, 0.22 + z * 0.156), lines: c.chart[`z${z}`] ? [c.chart[`z${z}`]] : [] }));
    // The band under the dial: the layout leaves DIAL_BAND_GAP plus the band's height free.
    // In the wide sizes the band runs under the gauge's own box; in the story size, margin to margin.
    const wide = b.W !== W;
    if (wide) labelledBar(b, { x: WIDE_RIGHT, y: box.y + box.h + DIAL_BAND_GAP, w: b.W - b.M - WIDE_RIGHT, h: 96 }, segs, { slots: true });
    else labelledBar(b, { x: M, y: box.y + box.h + DIAL_BAND_GAP, w: W - 2 * M, h: 96 }, segs, { slack: 60 });
  };
}

/** heart: 0 to the body max (or the peak plus 10 percent), filled to the peak, ticks for resting and a normal day. */
export function heartGauge(s: WrapStats, c: DeckCopy): ChartFn {
  return (b, box) => {
    const he = s.heart;
    const peak = heartPeak(s);
    const max = he.bodyMaxHr ?? Math.ceil(peak * 1.1);
    const ticks: GaugeTick[] = [];
    if (he.avgRestingHr !== null) ticks.push({ value: he.avgRestingHr, label: c.chart.rest ?? null });
    if (he.avgCycleHr !== null) ticks.push({ value: he.avgCycleHr, label: c.chart.day ?? null });
    gauge(b, box, peak, max, ticks);
  };
}

// ---------------------------------------------------------------- card charts

/** favourite: the top five sports by sessions, the favourite in the accent, each named under its segment. */
export function topSportsBar(s: WrapStats, c: DeckCopy): ChartFn {
  return (b, box) => {
    const tints = [b.c.accent, PALETTE.teal, PALETTE.chalk, mixHex(PALETTE.plate, PALETTE.bone, 0.3), mixHex(PALETTE.bone, b.c.ground, 0.55)];
    const segs = s.training.sports.slice(0, 5).map((sp, i): Segment => ({ value: sp.sessions, fill: tints[i], lines: [c.chart[`name${i}`], c.chart[`count${i}`]].filter((x): x is string => !!x) }));
    labelledBar(b, box, segs);
  };
}

/** load: minutes by category as one stacked bar, strength in the accent. */
export function categoryBar(s: WrapStats, c: DeckCopy): ChartFn {
  return (b, box) => {
    const cats = s.training.categories;
    const shades = [0.85, 0.62, 0.45, 0.32, 0.22, 0.16, 0.12, 0.1, 0.08, 0.06];
    let n = 0;
    const segs = cats.map((cat, i): Segment => ({
      value: cat.minutes,
      fill: cat.category === "lift" ? b.c.accent : mixHex(b.c.fg, b.c.ground, shades[n++]),
      lines: c.chart[`cat${i}`] ? [c.chart[`cat${i}`]] : [],
    }));
    labelledBar(b, box, segs);
  };
}

const topWeek = <T extends { weekStart: string }>(xs: T[], v: (x: T) => number) => xs.reduce<T | null>((b, w) => (!b || v(w) > v(b) ? w : b), null)?.weekStart ?? null;
/** The busiest lifting week, as the strip names it. */
export const liftingWeeks = (s: WrapStats): ChartFn => weekly(s, s.training.lifting.weekly, (w) => w.minutes, topWeek(s.training.lifting.weekly, (w) => w.minutes));
/** The busiest week, as the hero and headline name it. */
export const trainingWeeks = (s: WrapStats): ChartFn => weekly(s, s.training.weeks, (w) => w.minutes, s.training.busiestWeek?.weekStart ?? null);
/** The top climbing week, as the table names it. */
export const climbWeeks = (s: WrapStats): ChartFn => weekly(s, s.climb.weekly, (w) => w.gainMeter, topWeek(s.climb.weekly, (w) => w.gainMeter));

/** distance: weekly kilometres, with the top sports by distance named under the columns. */
export function distanceChart(s: WrapStats, c: DeckCopy): ChartFn {
  return (b, box) => {
    const labels = [0, 1, 2].map((i) => c.chart[`sport${i}`]).filter((x): x is string => !!x);
    const chartBox = labels.length ? { ...box, h: box.h - 64 } : box;
    // The highlighted week is the one that holds the longest session the strip names.
    weekly(s, s.distance.weekly, (w) => w.meter, s.distance.longest?.date ?? null)(b, chartBox);
    if (!labels.length) return;
    // As many sport labels as fit whole, at a size that suits the box: never cut off mid-word.
    const gap = 24;
    const size = box.w < 700 ? 22 : 28;
    let n = labels.length;
    while (n > 1 && labels.slice(0, n).some((l) => b.width(l, "B", size) > (box.w - gap * (n - 1)) / n)) n -= 1;
    const col = (box.w - gap * (n - 1)) / n;
    labels.slice(0, n).forEach((l, i) => b.text({ text: b.truncate(l, "B", size, col), x: box.x + i * (col + gap), baseline: box.y + box.h - 6, font: "B", size, color: i === 0 ? b.c.accentText : b.c.fg }));
  };
}

/** steps: one bar a month, the peak month in the accent, partial months as outlines. */
export function stepsMonths(s: WrapStats, c: DeckCopy): ChartFn {
  return (b, box) => {
    const months = s.steps.monthly;
    const values = months.map((m) => (m.daysWithCount > 0 ? m.total : null));
    const hi = argMax(values);
    const peakLabel = c.chart.peak;
    const area = peakLabel ? { ...box, y: box.y + 70, h: box.h - 70 } : box;
    columns(b, area, values, { hi, outline: months.map((m) => m.partial), ticks: months.map((m, i) => ({ i, label: tall(box) ? MONTH_SHORT[m.month].toLowerCase() : MONTH_LETTER[m.month] })) });
    if (peakLabel) b.text({ text: b.truncate(peakLabel, "B", 30, box.w), x: box.x, baseline: box.y + 30, font: "B", size: 30, color: b.c.accentText });
  };
}

/** zones: Z0 to Z5 as one stacked bar, darkest to the accent, with hours under each segment. */
/**
 * zones: minutes in each heart-rate zone of the counted workouts. A column per zone when the box
 * has the height, each labelled with its zone and time; a single stacked bar when it is short.
 */
export function zonesBar(s: WrapStats, c: DeckCopy): ChartFn {
  return (b, box) => {
    const mins = s.training.zones.minutes;
    const fill = (z: number) => (z === 5 ? b.c.accent : mixHex(b.c.fg, b.c.ground, 0.14 + z * 0.15));
    if (box.h < 260) {
      labelledBar(b, box, mins.map((m, z): Segment => ({ value: m, fill: fill(z), lines: c.chart[`z${z}`] ? [c.chart[`z${z}`]] : [] })), { slack: 60 });
      return;
    }
    const max = Math.max(1, ...mins);
    const pitch = box.w / 6;
    const col = pitch - 28;
    const bottom = box.y + box.h - 52;
    mins.forEach((m, z) => {
      const h = Math.max(m > 0 ? 6 : 0, (m / max) * (bottom - box.y));
      if (h > 0) b.rect(box.x + z * pitch, bottom - h, col, h, fill(z), 6);
      const label = c.chart[`z${z}`];
      if (label) b.text({ text: b.truncate(label, "B", LABEL, pitch - 12), x: box.x + z * pitch, baseline: bottom + 42, font: "B", size: LABEL, color: z === 5 ? b.c.fg : b.c.muted });
    });
    b.rect(box.x, bottom, box.w, 2, b.c.rule);
  };
}

/** Recovery by week (columns) and weekday (rows), in the three bands. */
function recoveryCells(s: WrapStats) {
  const first = monday(s.meta.windowStart);
  const weeks = Math.floor(daysBetween(first, s.meta.windowEnd) / 7) + 1;
  const cells = s.recovery.days.map((d) => ({ col: Math.floor(daysBetween(first, d.date) / 7), row: weekdayIndex(d.date), band: d.band, score: d.score }));
  return { first, weeks, cells };
}

const BAND_FILL = { green: RECOVERY_BANDS.green, yellow: RECOVERY_BANDS.amber, red: RECOVERY_BANDS.red } as const;

/** recovery: a week by weekday grid, the best week (at least four scores) outlined. */
export function recoveryGrid(s: WrapStats): ChartFn {
  return (b, box) => {
    const { first, weeks, cells } = recoveryCells(s);
    const sideways = tall(box);
    const ticksH = 48;
    const across = sideways ? 7 : weeks;
    const down = sideways ? weeks : 7;
    const cw = (sideways ? box.w - 60 : box.w - 48) / across;
    // Across the page the cells take the height they are given (up to four times their width),
    // so the grid fills its box instead of leaving a band under it.
    const ch = Math.min((box.h - ticksH) / down, sideways ? cw : cw * 4);
    const x0 = box.x + (sideways ? 60 : 24);
    const y0 = box.y;
    const pos = (col: number, row: number) => (sideways ? { x: x0 + row * cw, y: y0 + col * ch } : { x: x0 + col * cw, y: y0 + row * ch });
    for (const c of cells) {
      if (c.col < 0 || c.col >= weeks) continue;
      const p = pos(c.col, c.row);
      b.rect(p.x + 1.5, p.y + 1.5, Math.max(2, cw - 3), Math.max(2, ch - 3), BAND_FILL[c.band], 3);
    }
    const byWeek = new Map<number, number[]>();
    for (const c of cells) byWeek.set(c.col, [...(byWeek.get(c.col) ?? []), c.score]);
    let best: number | null = null;
    let bestAvg = -Infinity;
    for (const [col, xs] of byWeek) {
      const avg = xs.reduce((a, x) => a + x, 0) / xs.length;
      if (xs.length >= 4 && avg > bestAvg) {
        best = col;
        bestAvg = avg;
      }
    }
    if (best !== null) {
      const p = pos(best, 0);
      const w = sideways ? 7 * cw : cw;
      const h = sideways ? ch : 7 * ch;
      b.svg(p.x - 6, p.y - 6, w + 12, h + 12, [<rect key="best" x={3} y={3} width={w + 6} height={h + 6} rx={6} fill="none" stroke={b.c.fg} strokeWidth={5} />]);
    }
    const ticks = monthTicks(s, first, weeks);
    let last = -Infinity;
    ticks.forEach((t, k) => {
      if (sideways) {
        b.text({ text: t.label, x: box.x, baseline: y0 + t.i * ch + 20, font: "B", size: LABEL, color: b.c.muted, axis: true });
        return;
      }
      // Each letter at the first column of its month, inside the grid's own columns.
      const lw = b.width(t.label, "B", LABEL);
      const x = Math.min(x0 + weeks * cw - lw, x0 + t.i * cw);
      if (x < last + 28) return;
      b.text({ text: t.label, x, baseline: y0 + 7 * ch + 40, font: "B", size: LABEL, color: b.c.muted, axis: true });
      b.monthSpans.push({ label: t.label, x, w: lw, from: x0 + t.i * cw, to: x0 + (ticks[k + 1]?.i ?? weeks) * cw });
      last = x;
    });
  };
}

/** summary: the recovery grid, small, as a mosaic of the year. */
export function mosaic(s: WrapStats, c: DeckCopy): ChartFn {
  return (b, box) => {
    // Amber is the gold ground's own colour, so on a gold ground amber days use a darker shade.
    const fill = { ...BAND_FILL, yellow: b.c.ground.toLowerCase() === RECOVERY_BANDS.amber.toLowerCase() ? mixHex("#000000", b.c.ground, 0.22) : BAND_FILL.yellow };
    const legendH = 52;
    const { weeks, cells } = recoveryCells(s);
    const cw = box.w / weeks;
    const ch = Math.min(cw * 1.6, (box.h - legendH) / 7);
    const top = box.y + legendH + (box.h - legendH - ch * 7) / 2;
    for (const cell of cells) {
      if (cell.col < 0 || cell.col >= weeks) continue;
      b.rect(box.x + cell.col * cw + 1, top + cell.row * ch + 1, Math.max(2, cw - 2), Math.max(2, ch - 2), fill[cell.band], 2);
    }
    let lx = box.x;
    for (const [key, band] of [["green", "green"], ["amber", "yellow"], ["red", "red"]] as const) {
      const label = c.chart[key];
      if (!label) continue;
      b.rect(lx, box.y + 4, 26, 26, fill[band], 4);
      b.text({ text: label, x: lx + 38, baseline: box.y + 26, font: "B", size: LABEL, color: b.c.fg });
      lx += 38 + b.width(label, "B", LABEL) + 32;
    }
  };
}

const afterNoon = (m: number) => (m - 720 + 1440) % 1440;
const clockLabel = (afterNoonMin: number) => `${String(Math.floor(((afterNoonMin + 720) % 1440) / 60)).padStart(2, "0")}:00`;

/** sleep: one rounded band per week from median sleep to median wake, whiskers for the earliest and latest night. */
export function sleepBands(s: WrapStats): ChartFn {
  return (b, box) => {
    const groups = new Map<string, { on: number[]; off: number[] }>();
    for (const n of s.sleep.bands) {
      const k = monday(n.date);
      const g = groups.get(k) ?? { on: [], off: [] };
      g.on.push(afterNoon(n.onset));
      g.off.push(afterNoon(n.wake) < afterNoon(n.onset) ? afterNoon(n.wake) + 1440 : afterNoon(n.wake));
      groups.set(k, g);
    }
    const weeks = [...groups.entries()].sort((a, z) => (a[0] < z[0] ? -1 : 1));
    if (!weeks.length) return;
    const med = (xs: number[]) => [...xs].sort((a, z) => a - z)[Math.floor(xs.length / 2)];
    const lo = Math.floor((Math.min(...weeks.map(([, g]) => Math.min(...g.on))) - 30) / 120) * 120;
    const hi = Math.ceil((Math.max(...weeks.map(([, g]) => Math.max(...g.off))) + 30) / 120) * 120;
    const sideways = tall(box);
    const axisH = 56;
    if (sideways) {
      const top = box.y + axisH;
      const pitch = (box.h - axisH) / weeks.length;
      // One bar per week, always with a gap to the next: never wider than 70% of its slot.
      const band = Math.max(2, Math.min(pitch * 0.7, pitch - 3, 30));
      const x = (m: number) => box.x + ((m - lo) / (hi - lo)) * box.w;
      // Every two hours when the labels fit with room to spare, otherwise every four.
      const step = [120, 240, 360, 480].find((st) => (box.w * st) / (hi - lo) > b.width("00:00", "B", 24) + 32) ?? 480;
      let lastTick = -Infinity;
      for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) {
        const tx = x(t);
        b.rect(tx - 1, top - 10, 2, box.h - axisH + 10, b.c.rule);
        const label = clockLabel(t);
        const lw = b.width(label, "B", 24);
        const lx = Math.max(box.x, Math.min(box.x + box.w - lw, tx - lw / 2));
        if (lx < lastTick + 24) continue;
        lastTick = lx + lw;
        b.text({ text: label, x: lx, baseline: box.y + 26, font: "B", size: 24, color: b.c.muted, axis: true });
      }
      weeks.forEach(([, g], i) => {
        const cy = top + i * pitch + pitch / 2;
        const a = x(med(g.on));
        const z = x(med(g.off));
        b.rect(x(Math.min(...g.on)), cy - 1, Math.max(2, x(Math.max(...g.off)) - x(Math.min(...g.on))), 2, b.c.muted);
        b.rect(a, cy - band / 2, Math.max(band, z - a), band, b.c.accent, band / 2);
      });
      return;
    }
    // Wide boxes: weeks across, clock down.
    const left = box.x + 90;
    const pitch = (box.w - 90) / weeks.length;
    // One bar per week (median bedtime to median wake), never wider than 70% of its slot, so the
    // weeks stay separate even at the X and OG sizes.
    const band = Math.max(2, Math.min(pitch * 0.7, pitch - 3, 30));
    const y = (m: number) => box.y + ((m - lo) / (hi - lo)) * box.h;
    for (let t = lo; t <= hi; t += 120) b.text({ text: clockLabel(t), x: box.x, baseline: y(t) + 9, font: "B", size: 24, color: b.c.muted, axis: true });
    weeks.forEach(([, g], i) => {
      const cx = left + i * pitch + pitch / 2;
      const a = y(med(g.on));
      const z = y(med(g.off));
      b.rect(cx - band / 2, a, band, Math.max(band, z - a), b.c.accent, Math.min(band / 2, 6));
    });
  };
}

/** nights: the stage split as one bar, named under each part. */
export function stageBar(s: WrapStats, c: DeckCopy): ChartFn {
  return (b, box) => {
    const sh = s.nights.stageShare;
    if (!sh) return;
    labelledBar(b, box, [
      { value: sh.rem, fill: b.c.accent, lines: c.chart.rem ? [c.chart.rem] : [] },
      { value: sh.sws, fill: b.c.fg, lines: c.chart.sws ? [c.chart.sws] : [] },
      { value: sh.light, fill: mixHex(b.c.fg, b.c.ground, 0.4), lines: c.chart.light ? [c.chart.light] : [] },
    ]);
  };
}

/**
 * sleepneed: the average night built up step by step: baseline, plus sleep debt, plus strain,
 * minus what naps cut, ending at the need. The axis starts 30 minutes under the baseline so the
 * small parts stay visible; a break mark on the baseline bar says so.
 */
export function needWaterfall(s: WrapStats, c: DeckCopy): ChartFn {
  return (b, box) => {
    const n = s.sleepNeed;
    const base = n.avgBaselineMinutes ?? 0;
    const debt = Math.max(0, n.avgDebtMinutes ?? 0);
    const strain = Math.max(0, n.avgStrainNeedMinutes ?? 0);
    const nap = Math.max(0, n.avgNapReliefMinutes ?? 0);
    const need = n.avgTotalNeedMinutes ?? base + debt + strain - nap;
    if (base <= 0) return;
    // The axis starts under the baseline or under what was slept, whichever is lower, so the
    // "what you slept" line is always on it.
    const sleptMin = n.avgAsleepMinutes;
    const from = Math.min(base, sleptMin ?? base) - 30;
    const to = Math.max(base + debt + strain, need) + 6;
    const x = (m: number) => box.x + ((m - from) / (to - from)) * box.w;
    type Step = { key: string; a: number; z: number; fill: string; dashed?: boolean };
    const steps: Step[] = [{ key: "baseline", a: from, z: base, fill: b.c.fg }];
    let at = base;
    if (c.chart.debt && debt > 0) steps.push({ key: "debt", a: at, z: (at += debt), fill: b.c.accent });
    if (c.chart.strain && strain > 0) steps.push({ key: "strain", a: at, z: (at += strain), fill: mixHex(b.c.accent, b.c.ground, 0.5) });
    if (c.chart.nap && nap > 0) steps.push({ key: "nap", a: at - nap, z: at, fill: "none", dashed: true });
    steps.push({ key: "total", a: from, z: need, fill: b.c.fg });
    const pitch = Math.min(250, box.h / (steps.length + 0.8));
    const barH = 92;
    // Label boxes first: the baseline and total labels start at the axis; each step's label is
    // right-aligned to its own bar's right edge, so it reads with that bar.
    const labelAt = steps.map((st) => {
      const label = c.chart[st.key];
      if (!label) return null;
      const lw = b.width(label, "B", 32);
      const edge = st.key === "baseline" || st.key === "total" ? box.x : x(st.dashed ? st.z : Math.max(st.z, st.a)) - lw;
      return { label, lw, lx: Math.max(box.x, Math.min(box.x + box.w - lw, edge)) };
    });
    steps.forEach((st, i) => {
      const top = box.y + 60 + i * pitch;
      const barY = top + 30;
      const x1 = x(st.a);
      const w = Math.max(6, x(st.z) - x1);
      if (st.dashed) b.svg(x1 - 2, barY - 2, w + 4, barH + 4, [<rect key="d" x={3} y={3} width={w - 2} height={barH - 2} fill="none" stroke={b.c.fg} strokeWidth={4} strokeDasharray="10 7" />]);
      else b.rect(x1, barY, w, barH, st.fill, 4);
      if (st.key === "baseline" || st.key === "total") {
        // Axis break: two slashes near the start of a bar that does not begin at zero.
        b.svg(x1 + 22, barY - 8, 40, barH + 16, [<path key="br" d={`M 4 ${barH + 12} L 16 4 M 20 ${barH + 12} L 32 4`} stroke={b.c.ground} strokeWidth={7} />]);
      }
      // A thin connector from the end of each step to the next, broken around the next step's
      // label where the two would cross.
      if (i < steps.length - 1) {
        const ex = st.key === "nap" ? x(st.a) : x(st.z);
        const y1 = barY + barH;
        const y2 = barY + pitch;
        const next = labelAt[i + 1];
        const nextBase = top + pitch + 10;
        if (next && ex >= next.lx - 8 && ex <= next.lx + next.lw + 8) {
          const gapTop = nextBase - capHeight("B", 32) - 10;
          const gapBottom = nextBase + 12;
          if (gapTop > y1) b.rect(ex - 1, y1, 2, gapTop - y1, b.c.rule);
          if (y2 > gapBottom) b.rect(ex - 1, gapBottom, 2, y2 - gapBottom, b.c.rule);
        } else b.rect(ex - 1, y1, 2, y2 - y1, b.c.rule);
      }
      const l = labelAt[i];
      if (l) b.text({ text: l.label, x: l.lx, baseline: top + 10, font: "B", size: 32, color: st.key === "total" ? b.c.accentText : b.c.fg });
    });
    // What was actually slept, when it falls on the axis: a dashed line down the steps.
    const slept = n.avgAsleepMinutes;
    if (slept !== null && slept > from + 3 && slept < to) {
      const sx = x(slept);
      const y1 = box.y + 60 + 30;
      const y2 = box.y + 60 + (steps.length - 1) * pitch + 30 + barH + 24;
      // Broken around any step label it would run through.
      const gaps = labelAt
        .map((l, i) => (l && sx >= l.lx - 10 && sx <= l.lx + l.lw + 10 ? [box.y + 60 + i * pitch + 10 - capHeight("B", 32) - 12, box.y + 60 + i * pitch + 10 + 14] : null))
        .filter((g): g is number[] => g !== null)
        .sort((a, z) => a[0] - z[0]);
      let from = y1;
      for (const [g0, g1] of [...gaps, [y2, y2]]) {
        if (g0 > from + 4) b.svg(sx - 3, from, 6, g0 - from, [<path key="s" d={`M 3 0 L 3 ${g0 - from}`} stroke={b.c.fg} strokeWidth={4} strokeDasharray="12 10" />]);
        from = Math.max(from, g1);
      }
      if (c.chart.slept) {
        const lw = b.width(c.chart.slept, "B", 32);
        b.text({ text: c.chart.slept, x: Math.max(box.x, Math.min(box.x + box.w - lw, sx - lw / 2)), baseline: y2 + 44, font: "B", size: 32, color: b.c.fg });
      }
    }
  };
}

/** A line through the monthly points that have a value; returns the path data. */
function linePath(values: (number | null)[], x: (i: number) => number, y: (v: number) => number) {
  let d = "";
  let pen = false;
  values.forEach((v, i) => {
    if (v === null) {
      pen = false;
      return;
    }
    d += `${pen ? "L" : "M"} ${x(i).toFixed(1)} ${y(v).toFixed(1)} `;
    pen = true;
  });
  return d.trim();
}

/** Month letters under a monthly chart. */
function monthAxis(b: Builder, x: (i: number) => number, baseline: number) {
  const half = (x(1) - x(0)) / 2;
  for (let m = 0; m < 12; m++) {
    const w = b.width(MONTH_LETTER[m], "B", LABEL);
    b.text({ text: MONTH_LETTER[m], x: x(m) - 8, baseline, font: "B", size: LABEL, color: b.c.muted, axis: true });
    b.monthSpans.push({ label: MONTH_LETTER[m], x: x(m) - 8, w, from: x(m) - half, to: x(m) + half });
  }
}

/** hrv: the monthly mean as a line over a band from each month's low to its high, resting heart rate as a thin second line. */
export function hrvLine(s: WrapStats): ChartFn {
  return (b, chartBox) => {
    let box = chartBox;
    // Complete months only, the same months the headline compares.
    const full = (i: number) => s.meta.monthStatus[i] === "full";
    const h = { ...s.hrv, monthlyMean: s.hrv.monthlyMean.map((v, i) => (full(i) ? v : null)) };
    const bands = s.hrv.monthlyBand.map((v, i) => (full(i) ? v : null));
    const legendH = 50;
    box = { ...box, y: box.y + legendH, h: box.h - legendH };
    const vals = [...h.monthlyMean.flatMap((v) => (v === null ? [] : [v])), ...bands.flatMap((x) => (x ? [x.low, x.high] : []))];
    if (!vals.length) return;
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const plotH = box.h - 50;
    const x = (i: number) => box.x + 12 + (i / 11) * (box.w - 24);
    const y = (v: number) => box.y + plotH - ((v - lo) / Math.max(1, hi - lo)) * plotH;
    const pts = bands.flatMap((bd, i) => (bd ? [{ i, ...bd }] : []));
    const els = [];
    if (pts.length >= 2) {
      const up = pts.map((p) => `${(x(p.i) - box.x).toFixed(1)},${(y(p.high) - box.y).toFixed(1)}`);
      const down = [...pts].reverse().map((p) => `${(x(p.i) - box.x).toFixed(1)},${(y(p.low) - box.y).toFixed(1)}`);
      els.push(<polygon key="band" points={[...up, ...down].join(" ")} fill={mixHex(b.c.fg, b.c.ground, 0.2)} />);
    }
    const rhr = s.restingHr.monthlyMean.map((v, i) => (full(i) ? v : null));
    const rv = rhr.flatMap((v) => (v === null ? [] : [v]));
    if (rv.length >= 2) {
      const rlo = Math.min(...rv);
      const rhi = Math.max(...rv);
      const ry = (v: number) => box.y + plotH * 0.2 + (1 - (v - rlo) / Math.max(1, rhi - rlo)) * plotH * 0.6 - box.y;
      els.push(<path key="rhr" d={linePath(rhr, (i) => x(i) - box.x, ry)} stroke={b.c.fg} strokeWidth={3} strokeDasharray="8 8" fill="none" />);
    }
    els.push(<path key="hrv" d={linePath(h.monthlyMean, (i) => x(i) - box.x, (v) => y(v) - box.y)} stroke={b.c.accent} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />);
    b.svg(box.x, box.y, box.w, plotH + 4, els);
    monthAxis(b, x, box.y + box.h - 8);
    // Legend: the HRV line, the shaded monthly range, the dashed resting heart rate.
    const ly = box.y - legendH + 26;
    let lx = box.x;
    const item = (swatch: React.ReactNode, text: string) => {
      b.svg(lx, ly - 18, 40, 22, swatch, false);
      b.text({ text, x: lx + 52, baseline: ly, font: "B", size: LABEL, color: b.c.fg });
      lx += 52 + b.width(text, "B", LABEL) + 32;
    };
    item([<path key="a" d="M 0 11 L 40 11" stroke={b.c.accent} strokeWidth={8} strokeLinecap="round" />], "HRV");
    item([<rect key="b" x={0} y={1} width={40} height={20} rx={4} fill={mixHex(b.c.fg, b.c.ground, 0.2)} />], "monthly range");
    item([<path key="c" d="M 0 11 L 40 11" stroke={b.c.fg} strokeWidth={3} strokeDasharray="8 6" />], "resting heart rate");
  };
}

/** vitals: monthly averages of the lead metric, and the other as a thin second line when it qualifies. */
export function vitalsLine(s: WrapStats): ChartFn {
  return (b, box) => {
    const v = s.vitals;
    const lead = vitalsLead(s);
    const toMonths = (xs: { month: number; avg: number }[]) => {
      const out: (number | null)[] = Array.from({ length: 12 }, () => null);
      for (const m of xs) out[m.month] = m.avg;
      return out;
    };
    const main = toMonths(lead === "spo2" ? v.monthlySpo2 : v.monthlySkinTemp);
    const other = lead === "spo2" ? (v.skinNights >= 14 ? toMonths(v.monthlySkinTemp) : null) : v.spo2Nights >= 14 ? toMonths(v.monthlySpo2) : null;
    // A legend line on top, then the plot, which fills the chart's height. Each scale spans the
    // year's own range with a little room, and at least 0.6 points of SpO2 or 0.3 degrees, so a
    // flat year does not turn rounding noise into peaks.
    const span = (m: "spo2" | "skin") => (m === "spo2" ? 0.6 : 0.3);
    const legendY = box.y + 26;
    const names = { spo2: "SpO2", skin: "skin temperature" } as const;
    const otherKey = lead === "spo2" ? "skin" : "spo2";
    let lx = M;
    b.rect(lx, legendY - 12, 40, 8, b.c.accent, 4);
    lx += 56;
    lx = b.text({ text: names[lead], x: lx, baseline: legendY, font: "B", size: LABEL, color: b.c.fg }).x + b.width(names[lead], "B", LABEL) + 40;
    if (other) {
      b.svg(lx, legendY - 14, 40, 10, [<path key="l" d="M 0 5 L 40 5" stroke={b.c.fg} strokeWidth={3} strokeDasharray="8 6" />]);
      b.text({ text: names[otherKey], x: lx + 56, baseline: legendY, font: "B", size: LABEL, color: b.c.fg });
    }
    const top = 70;
    const plotH = box.h - 50 - top;
    const left = M;
    const width = W - 2 * M;
    const x = (i: number) => left + 12 + (i / 11) * (width - 24);
    const scale = (xs: (number | null)[], min: number, y0: number, h: number) => {
      const vs = xs.flatMap((q) => (q === null ? [] : [q]));
      const mid = (Math.min(...vs) + Math.max(...vs)) / 2;
      const range = Math.max(min, (Math.max(...vs) - Math.min(...vs)) * 1.08);
      return (q: number) => y0 + (0.5 - (q - mid) / range) * h;
    };
    const els = [];
    if (other) els.push(<path key="o" d={linePath(other, (i) => x(i), scale(other, span(otherKey), top + plotH * 0.15, plotH * 0.7))} stroke={b.c.fg} strokeWidth={3} strokeDasharray="8 8" fill="none" />);
    const ym = scale(main, span(lead), top + 10, plotH - 20);
    els.push(<path key="m" d={linePath(main, (i) => x(i), ym)} stroke={b.c.accent} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />);
    main.forEach((q, i) => {
      if (q !== null) els.push(<circle key={`p${i}`} cx={x(i)} cy={ym(q)} r={9} fill={b.c.accent} />);
    });
    // Drawn in a box between the side margins; the paths are shifted into its coordinates.
    b.svg(M, box.y, W - 2 * M, top + plotH + 4, [<g key="g" transform={`translate(${-M} 0)`}>{els}</g>]);
    monthAxis(b, x, box.y + box.h - 8);
  };
}
