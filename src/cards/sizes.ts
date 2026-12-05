export type CardSize = "story" | "x" | "og";

export interface SizeSpec {
  kind: CardSize;
  W: number;
  H: number;
  M: number;
  headSizes: readonly number[];
  headLines: number;
  headBase: number;
  metaGap: number;
  metaSize: number;
  heroGap: number;
  heroBottom: number;
  capBase: number;
  capSize: number;
  capLH: number;
  capLines: number;
  rowBase: number;
  rowSize: number;
  tlBase: number;
  tlSize: number;
  ruleGap: number;
  detBase: number | null;
  detSize: number;
  detLH: number;
  pillBottom: number;
  pillH: number;
  pillPad: number;
  footSize: number;
  counterTotal: number;
}

export const STORY: SizeSpec = {
  kind: "story",
  W: 1080,
  H: 1920,
  M: 76,
  headSizes: [72, 68, 64, 60, 56],
  headLines: 3,
  headBase: 164,
  metaGap: 64,
  metaSize: 32,
  heroGap: 70,
  heroBottom: 1215,
  capBase: 1294,
  capSize: 32,
  capLH: 42,
  capLines: 2,
  rowBase: 1452,
  rowSize: 36,
  tlBase: 1508,
  tlSize: 36,
  ruleGap: 28,
  detBase: 1582,
  detSize: 32,
  detLH: 46,
  pillBottom: 1840,
  pillH: 76,
  pillPad: 32,
  footSize: 34,
  counterTotal: 11,
};

export const X: SizeSpec = {
  kind: "x",
  W: 1200,
  H: 675,
  M: 80,
  headSizes: [50, 46, 42, 38],
  headLines: 2,
  headBase: 98,
  metaGap: 40,
  metaSize: 24,
  heroGap: 34,
  heroBottom: 430,
  capBase: 474,
  capSize: 24,
  capLH: 30,
  capLines: 1,
  rowBase: 514,
  rowSize: 26,
  tlBase: 548,
  tlSize: 26,
  ruleGap: 22,
  detBase: null,
  detSize: 0,
  detLH: 0,
  pillBottom: 627,
  pillH: 52,
  pillPad: 24,
  footSize: 24,
  counterTotal: 6,
};

/** The X frame with every y below the hero shifted up 45 px and the hero ending at 385. */
export const OG: SizeSpec = {
  ...X,
  kind: "og",
  H: 630,
  heroBottom: 385,
  capBase: X.capBase - 45,
  rowBase: X.rowBase - 45,
  tlBase: X.tlBase - 45,
  pillBottom: X.pillBottom - 45,
};

export const SIZES: Record<CardSize, SizeSpec> = { story: STORY, x: X, og: OG };
