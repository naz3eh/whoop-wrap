import { mixHex } from "@/design/color";
import { capHeight } from "../metrics";
import { foot, footer, header, M, strip, W, type Builder } from "./builder";
import type { LayoutInput } from "./types";

// dial: headline above, a centred gauge with the number inside it, the illustration small and
// tone on tone in the gauge's open bottom (never behind the digits), then the strip and an
// optional footnote. A card without a gauge of its own gets a plain ring filled to `copy.ring`.

export const DIAL = { stroke: 56, start: 135, sweep: 270 } as const;
/** Space between the dial's box and a band chart drawn under it (the hardest card's zones). */
export const DIAL_BAND_GAP = 30;
/** Height a band chart under the dial takes, with its labels. */
const BAND = 150;

/** The dial's centre and radius inside its square box. */
export function dialGeom(box: { x: number; y: number; w: number; h: number }) {
  return { ...DIAL, cx: box.x + box.w / 2, cy: box.y + box.h / 2, r: box.w / 2 - DIAL.stroke };
}

export function arcPath(r: number, from: number, to: number, cx: number, cy: number) {
  const p = (deg: number) => ({ x: cx + r * Math.cos((deg * Math.PI) / 180), y: cy + r * Math.sin((deg * Math.PI) / 180) });
  const a = p(from);
  const z = p(to);
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${z.x.toFixed(1)} ${z.y.toFixed(1)}`;
}

/** Baseline of the strip under the dial. */
const STRIP_BASE = 1540;

export async function dial(b: Builder, i: LayoutInput) {
  const { copy, frame } = i;
  header(b, frame);
  const headLast = b.lines({ text: copy.head, x: M, baseline: 232, width: W - 2 * M, font: "M", size: 44, color: b.c.fg, maxLines: 2, lineHeight: 54, tracking: -0.015, head: true });

  // The dial takes the height between the headline and the strip (less the band, if any), up to
  // the full content width, so a short headline or a card with no band never leaves a dead area.
  const top = headLast + 96;
  const stripTop = STRIP_BASE - capHeight("S", 104) - 120;
  const side = Math.min(W - 2 * M, stripTop - top - (i.band ? DIAL_BAND_GAP + BAND : 0));
  const box = { x: W / 2 - side / 2, y: top, w: side, h: side };
  const g = dialGeom(box);
  const polar = (r: number, deg: number) => ({ x: g.cx + r * Math.cos((deg * Math.PI) / 180), y: g.cy + r * Math.sin((deg * Math.PI) / 180) });
  const lx = g.cx - box.x;
  const ly = g.cy - box.y;
  if (i.gauge) i.chart(b, box);
  else {
    const f = Math.max(0, Math.min(1, copy.ring ?? 0));
    const paths = [<path key="t" d={arcPath(g.r, g.start, g.start + g.sweep, lx, ly)} stroke={b.c.accent} strokeWidth={g.stroke} fill="none" strokeLinecap="round" />];
    if (f > 0.005) paths.push(<path key="f" d={arcPath(g.r, g.start, g.start + g.sweep * f, lx, ly)} stroke={b.c.fg} strokeWidth={g.stroke} fill="none" strokeLinecap="round" />);
    b.svg(box.x, box.y, box.w, box.h, paths, "fill");
  }

  const size = b.fit(copy.hero, "S", 2 * (g.r - g.stroke) - 70, 290);
  const base = g.cy + capHeight("S", size) / 2 - 40;
  b.text({ text: copy.hero, center: g.cx, baseline: base, font: "S", size, color: b.c.fg, hero: true });
  b.text({ text: b.truncate(copy.heroUnit, "B", 34, 2 * g.r - 2 * g.stroke), center: g.cx, baseline: base + 70, font: "B", size: 34, color: b.c.fg });

  // The art sits in the gauge's open bottom, under the unit line, at low contrast, and stops
  // above the band or the strip.
  const end = polar(g.r, g.start);
  const artTop = Math.max(base + 94, end.y - 40);
  const floor = i.band ? box.y + box.h + DIAL_BAND_GAP - 16 : stripTop - 24;
  const probe = await i.getArt(i.art, b.c.fg, 250);
  const artSize = Math.round(Math.min(Math.round(g.r * 0.75), (floor - artTop) / Math.max(0.2, probe.box.y1 - probe.box.y0)));
  // About 65 percent of the usual tone-on-tone contrast, so it never competes with the number.
  const art = await i.getArt(i.art, mixHex(b.c.tone, b.c.ground, 0.65), artSize);
  b.image(art, g.cx - artSize / 2, artTop - art.box.y0 * artSize, artSize);

  strip(b, copy.strip, { x: M, width: W - 2 * M, baseline: STRIP_BASE, maxSize: 104, centerSingle: true });
  foot(b, copy.foot);
  footer(b, frame);
}
