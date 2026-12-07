import type { ArtName } from "@/art/categories";
import type { TintedArt } from "@/art/tint";
import type { DeckCopy } from "@/lib/copy/deck";
import type { Builder, Frame } from "./builder";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Tinted art with its inked box. Layouts ask for the colour and size they need. */
export type ArtSource = (name: ArtName, ink: string, size: number) => Promise<TintedArt>;

/** Draws a card's chart inside the box its layout hands over. Wide and tall boxes both work. */
export type ChartFn = (b: Builder, box: Box) => void;

export interface LayoutInput {
  copy: DeckCopy;
  frame: Frame;
  art: ArtName;
  /** An optional second, smaller stamp. */
  art2?: ArtName;
  getArt: ArtSource;
  chart: ChartFn;
  /** Height the chart wants in the poster, ledger and bleed layouts. */
  chartH?: number;
  /** True when the chart is a gauge drawn around the dial's centre. */
  gauge?: boolean;
  /** The chart is a proportion strip: its height is fixed by its labels, never grown to fill. */
  strip?: boolean;
  /** Dial only: the chart draws a band under the gauge, so the dial leaves room for it. */
  band?: boolean;
}

export type Layout = (b: Builder, input: LayoutInput) => Promise<void>;
