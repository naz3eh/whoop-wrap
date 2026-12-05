import type { ReactNode } from "react";
import { fitNumber } from "../fit";
import type { Ctx } from "../Frame";
import { capHeight } from "../metrics";
import { Rect, Text } from "../primitives";

/** Huge Bricolage number with its unit line under it. Returns the unit baseline. */
export function heroNumber(ctx: Ctx, big: string, unit: string, opts: { cap?: number; unitSize?: number; heroW?: number; top?: number } = {}) {
  const { s, measure, pal, mw } = ctx;
  const cap = opts.cap ?? 300;
  const size = Math.min(cap, fitNumber(measure, big, "D", opts.heroW ?? mw, cap, -0.02));
  const top = opts.top ?? ctx.heroTop;
  const base = top + capHeight("D", size);
  const els: ReactNode[] = [<Text key="big" text={big} x={s.M} baseline={base} font="D" size={size} color={pal.text} tracking={-0.02} />];
  let y = base;
  if (unit) {
    const us = fitNumber(measure, unit, "D", mw, opts.unitSize ?? 92, -0.01);
    y = base + (big.includes(",") ? 0.13 : 0.04) * size + 22 + capHeight("D", us);
    els.push(<Text key="unit" text={unit} x={s.M} baseline={y} font="D" size={us} color={pal.text} tracking={-0.01} />);
  }
  return { els, y, size };
}

export interface BarsOpts {
  x: number;
  yb: number;
  w: number;
  h: number;
  vals: (number | null)[];
  labels: string[];
  fills: string[];
  outline?: Set<number>;
  labelSize?: number;
  labelColor: string;
  minPitch?: number;
  every?: number;
  vfmt?: (v: number) => string;
  vsize?: number;
}

/** Flat vertical bars: 14 px radius, bar width 74 percent of the pitch. Null values draw no bar. */
export function bars(o: BarsOpts): ReactNode[] {
  const n = o.vals.length;
  const pitch = o.w / Math.max(n, o.minPitch ?? n);
  const bw = pitch * 0.74;
  const max = Math.max(0, ...o.vals.map((v) => v ?? 0)) || 1;
  const labelSize = o.labelSize ?? 34;
  const every = o.every ?? 1;
  const els: ReactNode[] = [];
  o.vals.forEach((v, i) => {
    const bx = o.x + i * pitch + (pitch - bw) / 2;
    if (v !== null) {
      const bh = Math.max(10, (v / max) * o.h);
      if (o.outline?.has(i)) els.push(<Rect key={`b${i}`} x={bx} y={o.yb - bh} w={bw} h={bh} r={14} stroke={o.fills[i]} strokeWidth={6} />);
      else els.push(<Rect key={`b${i}`} x={bx} y={o.yb - bh} w={bw} h={bh} r={14} fill={o.fills[i]} />);
      if (o.vfmt) {
        const vs = o.vsize ?? 34;
        els.push(<Text key={`v${i}`} text={o.vfmt(v)} center={bx + bw / 2} width={pitch + 40} baseline={o.yb - bh - 14} font="B" size={vs} color={o.labelColor} />);
      }
    }
    if (i % every === 0) {
      els.push(<Text key={`l${i}`} text={o.labels[i]} center={bx + bw / 2} width={pitch + 40} baseline={o.yb + labelSize + 14} font="B" size={labelSize} color={o.labelColor} />);
    }
  });
  return els;
}

export const MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
