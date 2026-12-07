import type { ReactNode } from "react";
import { categoryArt, type ArtName } from "@/art/categories";
import { getArt } from "@/art/tint";
import { cardColors, type ColorName } from "@/design/palette";
import { buildDeck, DECK_COPY, type DeckCopy, type DeckId, type LayoutId } from "@/lib/copy/deck";
import type { WrapStats } from "@/lib/stats/schema";
import { shortDate } from "@/lib/stats/time";
import { loadFonts } from "../fonts";
import { Builder, type ArtBox, type Frame, type TextBox } from "../layouts/builder";
import { bleed } from "../layouts/bleed";
import { dial } from "../layouts/dial";
import { ledger } from "../layouts/ledger";
import { poster } from "../layouts/poster";
import { split } from "../layouts/split";
import type { ChartFn, Layout, LayoutInput } from "../layouts/types";
import { WIDE_M, WIDE_SIZES, wide, type WideSize } from "../layouts/wide";
import { CARD_GROUND, isWideCard } from "./meta";
import {
  categoryBar,
  climbWeeks,
  distanceChart,
  heartGauge,
  hrvLine,
  liftingWeeks,
  mosaic,
  needWaterfall,
  recoveryGrid,
  sleepBands,
  stageBar,
  stepsMonths,
  strainGauge,
  topSportsBar,
  trainingWeeks,
  vitalsLine,
  zonesBar,
} from "./charts";

// Renders the training-first cards. Returns the element for satori, every text box placed and
// the inked box of every illustration, which verify:layout checks.

interface CardDef {
  accent: ColorName;
  art: (s: WrapStats) => ArtName;
  art2?: ArtName;
  chart: (s: WrapStats, c: DeckCopy) => ChartFn;
  /** Chart height in the poster, ledger and bleed layouts. */
  chartH?: number;
  gauge?: boolean;
  band?: boolean;
  /** The chart is a proportion strip, 24 px with labels: layouts space other content instead. */
  strip?: boolean;
}

const fav = (s: WrapStats) => categoryArt(s.training.favourite.bySessions?.category ?? "other");

export const CARDS: Record<DeckId, CardDef> = {
  favourite: { accent: "gold", art: fav, chart: topSportsBar, strip: true },
  load: { accent: "plate", art: () => "conditioning", chart: categoryBar, strip: true },
  lifting: { accent: "gold", art: () => "lift", art2: "barbell", chart: (s) => liftingWeeks(s), chartH: 200 },
  hardest: { accent: "ink", art: (s) => categoryArt(s.training.hardest!.category), chart: (s, c) => strainGauge(s, c, "workout"), gauge: true, band: true },
  week: { accent: "ink", art: (s) => categoryArt(s.training.busiestWeek?.topCategory ?? "other"), chart: (s) => trainingWeeks(s) },
  distance: { accent: "gold", art: () => "trail", chart: distanceChart, chartH: 280 },
  climb: { accent: "gold", art: () => "climb", chart: (s) => climbWeeks(s), chartH: 170 },
  steps: { accent: "plate", art: () => "steps", chart: stepsMonths, chartH: 260 },
  zones: { accent: "plate", art: () => "energy", chart: zonesBar, chartH: 100 },
  recovery: { accent: "ink", art: () => "recovery", chart: (s) => recoveryGrid(s) },
  sleep: { accent: "teal", art: () => "sleep", chart: (s) => sleepBands(s), chartH: 300 },
  nights: { accent: "teal", art: () => "nights", chart: stageBar, strip: true },
  sleepneed: { accent: "plate", art: () => "need", chart: needWaterfall, chartH: 420 },
  hrv: { accent: "gold", art: () => "pulse", chart: (s) => hrvLine(s), chartH: 560 },
  heart: { accent: "ink", art: () => "heart", chart: heartGauge, gauge: true },
  vitals: { accent: "ink", art: () => "vitals", chart: (s) => vitalsLine(s) },
  summary: { accent: "ink", art: (s) => (s.training.favourite.bySessions ? fav(s) : "energy"), chart: mosaic, chartH: 200 },
  strainday: { accent: "ink", art: () => "energy", chart: (s, c) => strainGauge(s, c, "day"), gauge: true },
};

export const LAYOUT_FNS: Record<LayoutId, Layout> = { poster, ledger, split, dial, bleed };

export function isBuiltDeckCard(id: string): id is DeckId {
  return id in CARDS;
}

export class CardUnavailableError extends Error {
  constructor(id: string) {
    super(`card ${id} has no data for this year`);
  }
}

export function dateRange(s: WrapStats): string {
  return `${shortDate(s.meta.windowStart)} – ${shortDate(s.meta.windowEnd)}, ${s.meta.year}`;
}

export interface BuiltCard {
  element: ReactNode;
  boxes: TextBox[];
  art: ArtBox[];
  data: ArtBox[];
  fill: ArtBox[];
  highlightWeek: string | null;
  monthSpans: Builder["monthSpans"];
  copy: DeckCopy;
  layout: LayoutId | "wide";
  size: CardSize;
}

export type CardSize = "story" | WideSize;

/** Pixel size of a card. */
export const sizeOf = (size: CardSize) => (size === "story" ? { W: 1080, H: 1920 } : WIDE_SIZES[size]);

/**
 * Builds a card. `layout` overrides the deck's choice (verify:layout uses it to try every
 * fallback). The X and OG sizes exist for the six cards in WIDE_IDS and use the wide layout.
 */
export async function buildDeckCard(id: DeckId, stats: WrapStats, opts: { host: string; layout?: LayoutId; size?: CardSize }): Promise<BuiltCard> {
  const deck = buildDeck(stats);
  const at = deck.findIndex((d) => d.id === id);
  if (at < 0) throw new CardUnavailableError(id);
  const size = opts.size ?? "story";
  if (size !== "story" && !isWideCard(id)) throw new CardUnavailableError(id);
  const def = CARDS[id];
  const layoutId: LayoutId | "wide" = size === "story" ? (opts.layout ?? deck[at].layout) : "wide";
  const layout = layoutId === "wide" ? wide : LAYOUT_FNS[layoutId];
  const fonts = await loadFonts();
  const c = cardColors(CARD_GROUND[id], def.accent);
  const copy = DECK_COPY[id](stats);
  const frame: Frame = { year: stats.meta.year, index: at + 1, total: deck.length, host: opts.host, range: dateRange(stats) };
  const b = size === "story" ? new Builder(fonts, c) : new Builder(fonts, c, { ...WIDE_SIZES[size], M: WIDE_M });
  const input: LayoutInput = {
    copy,
    frame,
    art: def.art(stats),
    art2: def.art2,
    getArt: (name, ink, size) => getArt(name, { ink, ground: c.ground, scale: size }),
    chart: (bb, box) => {
      // Everything a chart draws is data: art may never cover it.
      bb.inChart = true;
      try {
        def.chart(stats, copy)(bb, box);
      } finally {
        bb.inChart = false;
      }
    },
    chartH: def.chartH,
    strip: def.strip,
    gauge: def.gauge && (layoutId === "dial" || layoutId === "wide"),
    band: def.band && (layoutId === "dial" || layoutId === "wide"),
  };
  await layout(b, input);
  return { element: b.render(), boxes: b.boxes, art: b.art, data: b.data, fill: b.fill, highlightWeek: b.highlightWeek, monthSpans: b.monthSpans, copy, layout: layoutId, size };
}

/** The card as a PNG response, at the story, X or OG size. */
export async function renderDeckImage(id: DeckId, stats: WrapStats, opts: { host: string; size?: CardSize; headers?: Record<string, string> }) {
  const { ImageResponse } = await import("next/og");
  const fonts = await loadFonts();
  const { element } = await buildDeckCard(id, stats, opts);
  const { W, H } = sizeOf(opts.size ?? "story");
  return new ImageResponse(element as React.ReactElement, { width: W, height: H, fonts: fonts.satori, headers: opts.headers });
}
