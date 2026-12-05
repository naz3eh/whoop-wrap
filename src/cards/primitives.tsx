import type { CSSProperties, ReactNode } from "react";
import { FONT_FAMILY, topForBaseline, type FontKey } from "./metrics";

// Every element is absolutely positioned. Text is placed by its baseline.

export interface TextProps {
  text: string;
  baseline: number;
  font: FontKey;
  size: number;
  color: string;
  /** Left edge. */
  x?: number;
  /** Distance of the right edge from the right side of the canvas. */
  right?: number;
  /** Centre x (requires width). */
  center?: number;
  width?: number;
  tracking?: number;
}

/**
 * Satori leaves extra space after a word that ends in a kerned pair such as "w," "W." or "Y,"
 * (about the width of a letter at 52 px; checked on renders). A zero-width joiner between a letter
 * and a following comma or full stop stops that pair from kerning, which removes the gap. It is
 * added only when drawing; measurement and alt text use the plain string.
 */
export function kernSafe(text: string): string {
  return text.replace(/([A-Za-z])(?=[,.])/g, "$1\u200d");
}

export function Text({ text, baseline, font, size, color, x, right, center, width, tracking = 0 }: TextProps) {
  const lh = Math.round(size * 1.25);
  const f = FONT_FAMILY[font];
  const style: CSSProperties = {
    position: "absolute",
    top: topForBaseline(baseline, font, size, lh),
    height: lh,
    display: "flex",
    fontFamily: f.family,
    fontWeight: f.weight,
    fontSize: size,
    lineHeight: `${lh}px`,
    letterSpacing: tracking * size,
    color,
    whiteSpace: "nowrap",
  };
  if (center !== undefined && width !== undefined) {
    style.left = center - width / 2;
    style.width = width;
    style.justifyContent = "center";
  } else if (right !== undefined) {
    style.right = right;
    style.justifyContent = "flex-end";
  } else {
    style.left = x ?? 0;
  }
  return <div style={style}>{kernSafe(text)}</div>;
}

export function Rect(props: { x: number; y: number; w: number; h: number; r?: number; fill?: string; stroke?: string; strokeWidth?: number }) {
  const { x, y, w, h, r = 0, fill, stroke, strokeWidth = 6 } = props;
  const style: CSSProperties = {
    position: "absolute",
    left: x,
    top: y,
    width: Math.max(0, w),
    height: Math.max(0, h),
    borderRadius: r,
    display: "flex",
  };
  if (fill) style.backgroundColor = fill;
  if (stroke) style.border = `${strokeWidth}px solid ${stroke}`;
  return <div style={style} />;
}

export function Circle({ cx, cy, r, fill }: { cx: number; cy: number; r: number; fill: string }) {
  return <Rect x={cx - r} y={cy - r} w={2 * r} h={2 * r} r={r} fill={fill} />;
}

export function Svg({ x, y, w, h, children }: { x: number; y: number; w: number; h: number; children: ReactNode }) {
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: x, top: y }}>
      {children}
    </svg>
  );
}

/** A twelve-point burst as a flat polygon. */
export function Burst({ cx, cy, ro, ri, n = 12, fill, rot = 6 }: { cx: number; cy: number; ro: number; ri: number; n?: number; fill: string; rot?: number }) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n + (rot * Math.PI) / 180;
    const r = i % 2 === 0 ? ro : ri;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  const x0 = cx - ro;
  const y0 = cy - ro;
  return (
    <Svg x={x0} y={y0} w={2 * ro} h={2 * ro}>
      <polygon points={pts.map((p) => p.split(",").map((v, i) => (Number(v) - (i ? y0 : x0)).toFixed(1)).join(",")).join(" ")} fill={fill} />
    </Svg>
  );
}
