import type { ReactNode } from "react";
import { APP_NAME } from "@/config/brand";
import type { CardCopy } from "@/lib/copy/build";
import type { WrapStats } from "@/lib/stats/schema";
import { shortDate } from "@/lib/stats/time";
import { fitHeadline, fitLabel, fitLines, truncate, type Measure } from "./fit";
import { Rect, Text } from "./primitives";
import type { SizeSpec } from "./sizes";
import { muted, type CardPalette } from "./tokens";

export interface Ctx {
  s: SizeSpec;
  pal: CardPalette;
  soft: string;
  measure: Measure;
  stats: WrapStats;
  copy: CardCopy;
  /** Content width (canvas minus both margins). */
  mw: number;
  heroTop: number;
  heroBottom: number;
}

export interface FrameProps {
  s: SizeSpec;
  pal: CardPalette;
  measure: Measure;
  stats: WrapStats;
  copy: CardCopy;
  /** 1-based position in the set. */
  index: number;
  host: string;
  hero: (ctx: Ctx) => ReactNode;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * The frame owns every pixel outside the hero zone, so the bottom block sits at the same y on
 * every card. Heroes draw only between heroTop and heroBottom.
 */
export function CardFrame({ s, pal, measure, stats, copy, index, host, hero }: FrameProps) {
  const mw = s.W - 2 * s.M;
  const soft = muted(pal);
  const w = (t: string, f: "M" | "B" | "X" | "D", size: number, tr = 0) => measure(t, f, size, tr);
  const els: ReactNode[] = [];

  // Headline
  const head = fitHeadline(measure, copy.head, s.headSizes, mw, s.headLines, -0.025);
  const lh = Math.round(head.size * 1.1);
  head.lines.forEach((line, i) => {
    els.push(<Text key={`h${i}`} text={line} x={s.M} baseline={s.headBase + i * lh} font="M" size={head.size} color={pal.text} tracking={-0.025} />);
  });
  const lastHead = s.headBase + (head.lines.length - 1) * lh;

  // Meta row
  const meta = lastHead + s.metaGap;
  const counter = `${pad2(index)} / ${pad2(s.counterTotal)}`;
  const cw = w(counter, "M", s.metaSize);
  els.push(<Text key="ml" text={truncate(measure, copy.label, "M", s.metaSize, mw - cw - 40)} x={s.M} baseline={meta} font="M" size={s.metaSize} color={soft} />);
  els.push(<Text key="mc" text={counter} right={s.M} baseline={meta} font="M" size={s.metaSize} color={soft} />);
  const heroTop = meta + s.heroGap;

  // Captions
  const colw = (mw - (s.kind === "story" ? 48 : 40)) / 2;
  const caption = (text: string, side: "l" | "r") => {
    if (s.capLines > 1) {
      return fitLines(measure, text, "M", s.capSize, colw, s.capLines).map((line, i) => (
        <Text key={`c${side}${i}`} text={line} {...(side === "l" ? { x: s.M } : { right: s.M })} baseline={s.capBase + i * s.capLH} font="M" size={s.capSize} color={soft} />
      ));
    }
    const fitted = fitLabel(measure, text, "M", s.capSize, colw, 18);
    return [<Text key={`c${side}`} text={fitted.text} {...(side === "l" ? { x: s.M } : { right: s.M })} baseline={s.capBase} font="M" size={fitted.size} color={soft} />];
  };
  els.push(...caption(copy.cl, "l"), ...caption(copy.cr, "r"));

  // Label row and timeline
  const hw = mw / 2 - 20;
  const label = (t: string, size: number) => fitLabel(measure, t, "M", size, hw, Math.round(size * 0.78));
  const la = label(copy.la, s.rowSize);
  const lb = label(copy.lb, s.rowSize);
  els.push(<Text key="la" text={la.text} x={s.M} baseline={s.rowBase} font="M" size={la.size} color={pal.text} />);
  els.push(<Text key="lb" text={lb.text} right={s.M} baseline={s.rowBase} font="M" size={lb.size} color={pal.text} />);
  const va = truncate(measure, copy.va, "M", s.tlSize, hw);
  const vb = truncate(measure, copy.vb, "M", s.tlSize, hw);
  els.push(<Text key="va" text={va} x={s.M} baseline={s.tlBase} font="M" size={s.tlSize} color={pal.text} />);
  els.push(<Text key="vb" text={vb} right={s.M} baseline={s.tlBase} font="M" size={s.tlSize} color={pal.text} />);
  const x0 = s.M + w(va, "M", s.tlSize) + s.ruleGap;
  const x1 = s.W - s.M - w(vb, "M", s.tlSize) - s.ruleGap;
  if (x1 > x0 + 30) {
    const ry = Math.round(s.tlBase - s.tlSize * 0.36);
    els.push(<Rect key="rule" x={x0} y={ry - 1} w={x1 - x0} h={2} fill={pal.text} />);
  }

  // Detail lines (story only)
  if (s.detBase !== null) {
    copy.det.slice(0, 3).forEach((line, i) => {
      els.push(<Text key={`d${i}`} text={truncate(measure, line, "M", s.detSize, mw)} x={s.M} baseline={s.detBase! + i * s.detLH} font="M" size={s.detSize} color={pal.text} />);
    });
  }

  // Footer: date stamp left, solid ink pill right, same vertical centre. No strip behind it.
  const pillText = truncate(measure, host, "B", s.footSize, mw / 2);
  const pw = w(pillText, "B", s.footSize) + 2 * s.pillPad;
  const px1 = s.W - s.M;
  const px0 = px1 - pw;
  const cy = s.pillBottom - s.pillH / 2;
  const textBase = cy + (s.footSize * 0.727) / 2;
  // Solid ink pill with the host in the card colour. On cards whose text is lime (dark grounds)
  // an ink pill would vanish, so the pill takes the text colour with ink type, as in Vraj's spec.
  const darkGround = pal.text.toUpperCase() !== "#121212";
  els.push(<Rect key="pill" x={px0} y={s.pillBottom - s.pillH} w={pw} h={s.pillH} r={s.pillH / 2} fill={darkGround ? pal.text : "#121212"} />);
  els.push(<Text key="pt" text={pillText} x={px0 + s.pillPad} baseline={textBase} font="B" size={s.footSize} color={darkGround ? "#121212" : pal.bg} />);
  const full = `${APP_NAME} ${stats.meta.year} · ${shortDate(stats.meta.windowStart)} – ${shortDate(stats.meta.windowEnd)}`;
  const left = w(full, "B", s.footSize) * 1.02 <= px0 - s.M - 24 ? full : `${APP_NAME} ${stats.meta.year}`;
  els.push(<Text key="fl" text={left} x={s.M} baseline={textBase} font="B" size={s.footSize} color={pal.text} />);

  const ctx: Ctx = { s, pal, soft, measure, stats, copy, mw, heroTop, heroBottom: s.heroBottom };

  return (
    <div
      style={{
        width: s.W,
        height: s.H,
        display: "flex",
        position: "relative",
        backgroundColor: pal.bg,
        overflow: "hidden",
      }}
    >
      {hero(ctx)}
      {els}
    </div>
  );
}
