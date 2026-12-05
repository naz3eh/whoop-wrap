import type { ReactNode } from "react";
import { PERSONA_NAMES, PERSONA_TYPES } from "@/config/persona";
import { fmtInt } from "@/lib/copy/format";
import { argMax } from "@/lib/stats/math";
import { addDays, dayOfMonth, lastDayOfMonth, MONTH_SHORT } from "@/lib/stats/time";
import type { CardId } from "@/lib/copy/build";
import { fitLabel, fitNumber } from "../fit";
import type { Ctx } from "../Frame";
import { capHeight } from "../metrics";
import { Circle, Rect, Svg, Text } from "../primitives";
import { BAND, mix, P } from "../tokens";
import { bars, heroNumber, MONTH_LETTERS } from "./common";

const partialSet = (ctx: Ctx) => new Set(ctx.stats.meta.monthStatus.flatMap((m, i) => (m === "partial" ? [i] : [])));
const peakOr = (pick: number | null, vals: (number | null)[]) => pick ?? argMax(vals);

function monthChart(ctx: Ctx, y: number, vals: (number | null)[], peak: number | null): ReactNode[] {
  const yb = ctx.heroBottom - 34 - 14;
  const h = Math.min(560, yb - (y + 50));
  return bars({
    x: ctx.s.M,
    yb,
    w: ctx.mw,
    h,
    vals,
    labels: MONTH_LETTERS,
    fills: vals.map((_, i) => (i === peak ? ctx.pal.accent : ctx.pal.text)),
    outline: partialSet(ctx),
    labelSize: 34,
    labelColor: ctx.pal.text,
    minPitch: 12,
  });
}

function sleep(ctx: Ctx) {
  const { els, y } = heroNumber(ctx, ctx.copy.hero, ctx.copy.unit);
  const vals = ctx.stats.sleep.monthlyAvgHours;
  return [...els, ...monthChart(ctx, y, vals, peakOr(ctx.stats.sleep.highMonth, vals))];
}

function heatmap(ctx: Ctx) {
  const { s, pal, stats, measure } = ctx;
  const els: ReactNode[] = [];
  const byDate = new Map(stats.recovery.days.map((d) => [d.date, d.band]));
  const partial = partialSet(ctx);
  const gx = s.M + 104;
  const gw = s.W - s.M - gx;
  const pitch = gw / 31;
  const cw = pitch * 0.8;
  const gy = ctx.heroTop + 10;
  const ly = ctx.heroBottom - 48;
  const rh = (ly - 30 - gy) / 12;
  const ch = rh * 0.78;
  const year = stats.meta.year;
  for (let m = 0; m < 12; m++) {
    const ry = gy + m * rh;
    els.push(<Text key={`m${m}`} text={`${MONTH_SHORT[m]}${partial.has(m) ? "*" : ""}`} x={s.M} baseline={ry + ch / 2 + 11} font="B" size={30} color={pal.text} />);
    const last = dayOfMonth(lastDayOfMonth(year, m));
    for (let d = 1; d <= last; d++) {
      const date = addDays(`${year}-${String(m + 1).padStart(2, "0")}-01`, d - 1);
      if (date > stats.meta.windowEnd) break;
      const band = byDate.get(date);
      const x = gx + (d - 1) * pitch;
      els.push(<Rect key={`c${m}-${d}`} x={x} y={ry} w={cw} h={ch} r={6} fill={band ? BAND[band] : BAND.empty} />);
    }
  }
  let x = s.M;
  for (const band of ["red", "yellow", "green"] as const) {
    els.push(<Rect key={`sw${band}`} x={x} y={ly} w={46} h={46} r={11} fill={BAND[band]} />);
    els.push(<Text key={`sl${band}`} text={band} x={x + 60} baseline={ly + 34} font="B" size={32} color={pal.text} />);
    x += 60 + measure(band, "B", 32) + 40;
  }
  if (partial.size) {
    els.push(<Text key="star" text={partial.size > 1 ? "* partial months" : "* partial month"} right={s.M} baseline={ly + 34} font="B" size={32} color={pal.text} />);
  }
  return els;
}

function strain(ctx: Ctx) {
  const { s, pal, copy } = ctx;
  const { els, y } = heroNumber(ctx, copy.hero, copy.unit);
  const y0 = y + 40;
  const rh = Math.min(170, (ctx.heroBottom - y0 - 40) / 3);
  copy.items.slice(0, 3).forEach((chip, i) => {
    const yy = y0 + i * (rh + 20);
    const numSize = Math.min(100, Math.floor(rh * 0.62));
    els.push(<Rect key={`chip${i}`} x={s.M} y={yy} w={ctx.mw} h={rh} r={rh * 0.28} fill={P.ink} />);
    els.push(<Text key={`cv${i}`} text={chip.value} x={s.M + 40} baseline={yy + rh / 2 + capHeight("D", numSize) / 2} font="D" size={numSize} color={P.lime} tracking={-0.02} />);
    els.push(<Text key={`cl${i}`} text={chip.label} right={s.M + 40} baseline={yy + rh / 2 + 15} font="X" size={42} color={pal.bg} />);
  });
  return els;
}

/** Smooth path through points (Catmull-Rom converted to cubic Beziers). */
function smoothPath(pts: [number, number][]): string {
  if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]}`;
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

function hrv(ctx: Ctx) {
  const { s, pal, stats, copy } = ctx;
  const { els, y } = heroNumber(ctx, copy.hero, copy.unit);
  const vals = stats.hrv.monthlyMean;
  const peak = peakOr(stats.hrv.highMonth, vals);
  const pitch = ctx.mw / 12;
  const labelBase = ctx.heroBottom;
  const top = y + 70;
  const bottom = labelBase - 34 - 40;
  const present = vals.filter((v): v is number => v !== null);
  if (present.length) {
    const lo = Math.min(...present);
    const hi = Math.max(...present);
    const span = hi - lo || 1;
    const px = (i: number) => (i + 0.5) * pitch;
    const py = (v: number) => (hi === lo ? (bottom - top) / 2 : (1 - (v - lo) / span) * (bottom - top));
    const runs: [number, number][][] = [];
    let cur: [number, number][] = [];
    vals.forEach((v, i) => {
      if (v === null) {
        if (cur.length) runs.push(cur);
        cur = [];
      } else cur.push([px(i), py(v)]);
    });
    if (cur.length) runs.push(cur);
    const pad = 24;
    els.push(
      <Svg key="line" x={s.M} y={top - pad} w={ctx.mw} h={bottom - top + 2 * pad}>
        {runs.map((r, i) => (
          <path key={i} d={smoothPath(r.map(([a, b]) => [a, b + pad]))} fill="none" stroke={pal.text} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {vals.map((v, i) =>
          v === null ? null : <circle key={`d${i}`} cx={px(i)} cy={py(v) + pad} r={i === peak ? 22 : 12} fill={i === peak ? pal.accent : pal.text} />,
        )}
      </Svg>,
    );
  }
  MONTH_LETTERS.forEach((l, i) => {
    els.push(<Text key={`ml${i}`} text={l} center={s.M + (i + 0.5) * pitch} width={pitch} baseline={labelBase} font="B" size={34} color={pal.text} />);
  });
  return els;
}

function sports(ctx: Ctx) {
  const { s, pal, copy, measure } = ctx;
  const { els, y } = heroNumber(ctx, copy.hero, copy.unit);
  const rows = copy.items.slice(0, 5);
  if (!rows.length) return els;
  const max = Math.max(...rows.map((r) => Number(r.value.replace(/,/g, "")))) || 1;
  const y0 = y + 36;
  const pitch = Math.min(116, (ctx.heroBottom - y0) / rows.length);
  const track = mix(pal.accent, pal.bg, 0.4);
  rows.forEach((r, i) => {
    const yy = y0 + i * pitch + 36;
    const vt = `${r.value} min`;
    const vw = measure(vt, "B", 36);
    const name = fitLabel(measure, r.label, "X", 36, ctx.mw - vw - 30, 28);
    const bh = pitch * 0.26;
    const v = Number(r.value.replace(/,/g, ""));
    els.push(<Text key={`n${i}`} text={name.text} x={s.M} baseline={yy} font="X" size={name.size} color={pal.text} />);
    els.push(<Text key={`v${i}`} text={vt} right={s.M} baseline={yy} font="B" size={36} color={pal.text} />);
    els.push(<Rect key={`t${i}`} x={s.M} y={yy + 16} w={ctx.mw} h={bh} r={bh / 2} fill={track} />);
    els.push(<Rect key={`b${i}`} x={s.M} y={yy + 16} w={Math.max(bh, (ctx.mw * v) / max)} h={bh} r={bh / 2} fill={pal.text} />);
  });
  return els;
}

function zones(ctx: Ctx) {
  const { s, pal, stats, copy } = ctx;
  const { els, y } = heroNumber(ctx, copy.hero, copy.unit);
  const vals = stats.zones.minutes;
  const peak = stats.zones.peakZone;
  const yb = ctx.heroBottom - 34 - 14;
  const h = Math.min(520, yb - (y + 80));
  return [
    ...els,
    ...bars({
      x: s.M,
      yb,
      w: ctx.mw,
      h,
      vals: stats.zones.totalMinutes > 0 ? vals : vals.map(() => null),
      labels: ["Z0", "Z1", "Z2", "Z3", "Z4", "Z5"],
      fills: vals.map((_, i) => (i === peak ? pal.accent : pal.text)),
      labelSize: 34,
      labelColor: pal.text,
      vfmt: (v) => fmtInt(v),
      vsize: 30,
    }),
  ];
}

function streaks(ctx: Ctx) {
  const { s, pal, stats, copy } = ctx;
  const { els, y } = heroNumber(ctx, copy.hero, copy.unit, { cap: 340, unitSize: 84, heroW: 640 });
  const scores = stats.streaks.green.scores;
  const n = scores.length;
  if (!n) return els;
  const yb = ctx.heroBottom - 30 - 14;
  const h = Math.min(520, yb - (y + 80));
  return [
    ...els,
    ...bars({
      x: s.M,
      yb,
      w: ctx.mw,
      h,
      vals: scores.map((d) => d.score),
      labels: scores.map((d) => String(dayOfMonth(d.date))),
      fills: scores.map(() => pal.text),
      labelSize: 30,
      labelColor: pal.text,
      minPitch: 10,
      every: n <= 16 ? 1 : Math.ceil(n / 16),
      vfmt: n <= 16 ? (v) => String(v) : undefined,
      vsize: 30,
    }),
  ];
}

function compare(ctx: Ctx) {
  const { s, pal, copy, measure } = ctx;
  const { els, y } = heroNumber(ctx, copy.hero, copy.unit);
  const rows = copy.items.slice(0, 2);
  if (rows.length < 2) return els;
  const c = ctx.stats.comparisons;
  const values = c ? [c.you, c.them] : [1, 1];
  const max = Math.max(...values) || 1;
  const avail = ctx.heroBottom - (y + 40);
  const gap = Math.min(200, avail / 2);
  let yy = y + 40 + (avail - 2 * gap) / 2 + 60;
  const track = mix(pal.text, pal.bg, 0.1);
  rows.forEach((r, i) => {
    const vw = measure(r.value, "X", 40);
    const label = fitLabel(measure, r.label, "X", 40, ctx.mw - vw - 30, 28);
    els.push(<Text key={`rl${i}`} text={label.text} x={s.M} baseline={yy} font="X" size={label.size} color={pal.text} />);
    els.push(<Text key={`rv${i}`} text={r.value} right={s.M} baseline={yy} font="X" size={40} color={pal.text} />);
    els.push(<Rect key={`rt${i}`} x={s.M} y={yy + 22} w={ctx.mw} h={78} r={39} fill={track} />);
    els.push(<Rect key={`rb${i}`} x={s.M} y={yy + 22} w={Math.max(78, (ctx.mw * values[i]) / max)} h={78} r={39} fill={i === 0 ? pal.accent : pal.text} />);
    yy += gap;
  });
  return els;
}

function persona(ctx: Ctx) {
  const { s, pal, stats, copy, measure } = ctx;
  const els: ReactNode[] = [];
  const words = copy.hero.split(" ");
  const pillH = 88;
  const rowPitch = 106;
  const gridTop = ctx.heroBottom - (3 * rowPitch - 18);
  const avail = gridTop - ctx.heroTop - 20 - 40;
  const perLine = Math.min(...words.map((w) => fitNumber(measure, w, "D", ctx.mw, 340, -0.02)));
  const byHeight = avail / (0.7 + 0.93 * (words.length - 1) + 0.05);
  const size = Math.floor(Math.min(340, perLine, byHeight));
  // Centre the name block in the space above the pills, so a one-word name leaves no empty band.
  const blockH = capHeight("D", size) + 0.93 * size * (words.length - 1);
  let yy = ctx.heroTop + 20 + Math.max(0, (avail - blockH) / 2);
  words.forEach((w, i) => {
    yy += i === 0 ? capHeight("D", size) : 0.93 * size;
    els.push(<Text key={`w${i}`} text={w} x={s.M} baseline={yy} font="D" size={size} color={pal.text} tracking={-0.02} />);
  });
  const pw = (ctx.mw - 24) / 2;
  PERSONA_TYPES.forEach((t, i) => {
    const x = s.M + (i % 2) * (pw + 24);
    const yb = gridTop + Math.floor(i / 2) * rowPitch;
    const on = stats.persona.id === t;
    const name = PERSONA_NAMES[t].replace(/^The /, "");
    const label = fitLabel(measure, name, "B", 34, pw - 48, 26);
    els.push(on ? <Rect key={`p${i}`} x={x} y={yb} w={pw} h={pillH} r={pillH / 2} fill={P.ink} /> : <Rect key={`p${i}`} x={x} y={yb} w={pw} h={pillH} r={pillH / 2} stroke={P.ink} strokeWidth={6} />);
    els.push(<Text key={`pt${i}`} text={label.text} center={x + pw / 2} width={pw} baseline={yb + pillH / 2 + capHeight("B", label.size) / 2} font="B" size={label.size} color={on ? pal.bg : pal.text} />);
  });
  return els;
}

function summary(ctx: Ctx) {
  const { s, pal, copy, measure } = ctx;
  const els: ReactNode[] = [];
  const items = copy.items;
  const rh = (ctx.heroBottom - ctx.heroTop) / items.length;
  items.forEach((it, i) => {
    const t0 = ctx.heroTop + i * rh;
    els.push(<Rect key={`hl${i}`} x={s.M} y={t0} w={ctx.mw} h={6} r={3} fill={pal.accent} />);
    const size = fitNumber(measure, it.value, "D", 420, Math.min(110, rh * 0.62), -0.02);
    const sw = measure(it.value, "D", size, -0.02);
    els.push(<Text key={`sv${i}`} text={it.value} x={s.M} baseline={t0 + rh / 2 + capHeight("D", size) / 2 + 3} font="D" size={size} color={pal.text} tracking={-0.02} />);
    const label = fitLabel(measure, it.label, "X", 38, ctx.mw - sw - 40, 28);
    els.push(<Text key={`sl${i}`} text={label.text} right={s.M} baseline={t0 + rh / 2 + 13} font="X" size={label.size} color={P.cream} />);
  });
  return els;
}

function closing(ctx: Ctx) {
  const { s, pal, measure } = ctx;
  const bot = ctx.heroBottom;
  const els: ReactNode[] = [
    <Circle key="c1" cx={s.W - 10} cy={bot - 200} r={200} fill={pal.accent} />,
    <Circle key="c2" cx={s.M + 90} cy={bot - 90} r={90} fill={P.pink} />,
  ];
  const lines = ["On to the", "next one."];
  const circleTop = bot - 400;
  // Two cap heights and one line gap must end at least 28 px above the blue circle.
  const byHeight = (circleTop - 28 - (ctx.heroTop + 40)) / (2 * 0.7 + 0.16);
  const size = Math.floor(Math.min(300, byHeight, ...lines.map((l) => fitNumber(measure, l, "D", ctx.mw, 300, -0.02))));
  let y = ctx.heroTop + 40;
  lines.forEach((l, i) => {
    y += capHeight("D", size);
    els.push(<Text key={`t${i}`} text={l} x={s.M} baseline={y} font="D" size={size} color={pal.text} tracking={-0.02} />);
    y += 0.16 * size;
  });
  return els;
}

export const STORY_HEROES: Record<CardId, (ctx: Ctx) => ReactNode> = {
  sleep,
  heatmap,
  strain,
  hrv,
  sports,
  zones,
  streaks,
  compare,
  persona,
  summary,
  closing,
};
