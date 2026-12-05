import type { ReactNode } from "react";
import type { XCardId } from "@/lib/copy/build";
import { fitLabel, fitNumber } from "../fit";
import type { Ctx } from "../Frame";
import { capHeight } from "../metrics";
import { Burst, Circle, Rect, Text } from "../primitives";
import { P } from "../tokens";

/** Compact hero: Bricolage number with the unit inline on the same baseline, plus an optional shape. */
function xHero(ctx: Ctx, big: string, unit: string, cap: number, shape: "circle" | "burst" | null): ReactNode[] {
  const { s, pal, measure, mw } = ctx;
  const top = ctx.heroTop;
  const bot = ctx.heroBottom;
  let us = 64;
  let uw = unit ? measure(unit, "D", us, -0.01) : 0;
  if (uw > mw * 0.5) {
    us = fitNumber(measure, unit, "D", mw * 0.5, 64, -0.01, 30);
    uw = measure(unit, "D", us, -0.01);
  }
  const gap = unit ? uw + 26 : 0;
  const size = Math.min(cap, fitNumber(measure, big, "D", mw - gap, cap, -0.02), Math.floor((bot - top) / 0.7));
  const bw = measure(big, "D", size, -0.02);
  const base = top + (bot - top + capHeight("D", size)) / 2;
  const free = s.W - (s.M + bw + gap);
  const els: ReactNode[] = [];
  if (shape && free >= 230) {
    const r = Math.min((bot - top) / 2, free / 2 + 40);
    const cx = s.W - r + r * 0.35;
    const cy = (top + bot) / 2;
    els.push(shape === "burst" ? <Burst key="shape" cx={cx} cy={cy} ro={r * 1.0} ri={r * 0.66} fill={pal.accent} /> : <Circle key="shape" cx={cx} cy={cy} r={r} fill={pal.accent} />);
  }
  els.push(<Text key="big" text={big} x={s.M} baseline={base} font="D" size={size} color={pal.text} tracking={-0.02} />);
  if (unit) els.push(<Text key="unit" text={unit} x={s.M + bw + 26} baseline={base} font="D" size={us} color={pal.text} tracking={-0.01} />);
  return els;
}

const TILE_COLORS = [P.lilac, P.pink, P.lime, P.cream, P.blue, P.tangerine];

function summaryTiles(ctx: Ctx): ReactNode[] {
  const { s, measure, copy } = ctx;
  const els: ReactNode[] = [];
  const gap = 12;
  const tw = (ctx.mw - 2 * gap) / 3;
  const th = (ctx.heroBottom - ctx.heroTop - gap) / 2;
  copy.items.slice(0, 6).forEach((it, i) => {
    const x = s.M + (i % 3) * (tw + gap);
    const y = ctx.heroTop + Math.floor(i / 3) * (th + gap);
    const fill = TILE_COLORS[i];
    const fg = fill === P.blue ? P.lime : P.ink;
    const size = fitNumber(measure, it.value, "D", tw - 44, Math.min(70, th * 0.5), -0.02);
    const label = fitLabel(measure, it.label, "B", 22, tw - 44, 16);
    els.push(<Rect key={`t${i}`} x={x} y={y} w={tw} h={th} r={24} fill={fill} />);
    els.push(<Text key={`v${i}`} text={it.value} x={x + 22} baseline={y + 20 + capHeight("D", size)} font="D" size={size} color={fg} tracking={-0.02} />);
    els.push(<Text key={`l${i}`} text={label.text} x={x + 22} baseline={y + th - 18} font="B" size={label.size} color={fg} />);
  });
  return els;
}

const strip = (u: string) => u.replace(/\.$/, "");

export const X_HEROES: Record<XCardId, (ctx: Ctx) => ReactNode> = {
  sleep: (c) => xHero(c, c.copy.hero, strip(c.copy.unit), 210, "circle"),
  strain: (c) => xHero(c, c.copy.hero, strip(c.copy.unit), 210, "circle"),
  hrv: (c) => xHero(c, c.copy.hero, strip(c.copy.unit), 210, "circle"),
  streaks: (c) => xHero(c, c.copy.hero, strip(c.copy.unit), 210, "burst"),
  persona: (c) => xHero(c, c.copy.hero, "", 190, "burst"),
  summary: summaryTiles,
};
