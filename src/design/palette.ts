import { contrast, mixHex } from "./color";

// Year Wrap's card palette. Flat colours only. The brief's starting values sat too close to the
// reference kit (RGB distance under 60 from its ink, cream or forest), so iron, chalk, plate, plum,
// ink and bone were nudged to the nearest shade that passes both the distance check and WCAG AA.
// Brief values: iron #1B1F2A, chalk #DADFE6, plate #D62839, plum #3A2147, ink #10131A, bone #F4F1EA.

export const PALETTE = {
  /** Grounds. */
  iron: "#2C3D66",
  chalk: "#C5CDD0",
  plate: "#B8202F",
  gold: "#F4B63F",
  teal: "#17A398",
  plum: "#3D1E4A",
  /** Text on light grounds. */
  ink: "#26175A",
  /** Text on dark grounds. */
  bone: "#F2DCA6",
} as const;

/** Recovery bands, for charts only. Our own shades. */
export const RECOVERY_BANDS = { red: "#D62839", amber: "#F4B63F", green: "#3DBE6B" } as const;

export type GroundName = "iron" | "chalk" | "plate" | "gold" | "teal" | "plum";
export const GROUNDS: readonly GroundName[] = ["iron", "chalk", "plate", "gold", "teal", "plum"];
export type ColorName = keyof typeof PALETTE;

/** Text colour for each ground. */
export const TEXT_ON: Record<GroundName, "ink" | "bone"> = {
  iron: "bone",
  plum: "bone",
  plate: "bone",
  chalk: "ink",
  gold: "ink",
  teal: "ink",
};

export interface CardColors {
  ground: string;
  fg: string;
  /** Secondary text: fg over the ground at 76 percent or more, raised until it reaches AA. */
  muted: string;
  /** Hairlines and chart tracks. */
  rule: string;
  accent: string;
  /** The accent where it passes 3:1 on the ground (text 26 px bold and up), otherwise the text colour. */
  accentText: string;
  /** A darker shade of the ground for tone-on-tone art. Never a new hue. */
  tone: string;
}

function mutedText(fg: string, bg: string): string {
  for (let t = 0.76; t < 1; t += 0.02) {
    const m = mixHex(fg, bg, t);
    if (contrast(m, bg) >= 4.6) return m;
  }
  return fg;
}

export function cardColors(ground: GroundName, accent: ColorName): CardColors {
  const bg = PALETTE[ground];
  const fg = PALETTE[TEXT_ON[ground]];
  return {
    ground: bg,
    fg,
    muted: mutedText(fg, bg),
    rule: mixHex(fg, bg, 0.3),
    accent: PALETTE[accent],
    accentText: contrast(PALETTE[accent], bg) >= 3 ? PALETTE[accent] : fg,
    tone: mixHex("#000000", bg, ground === "chalk" || ground === "gold" || ground === "teal" ? 0.1 : 0.2),
  };
}

/** The reference kit's colours named in the brief. No palette colour may sit within RGB distance 60. */
export const VRAJ_CORE = ["#C6F432", "#2C46F5", "#FF6B1B", "#FF4FA0", "#B9A6FF", "#0D3B2E", "#F3EFE6", "#121212"] as const;

/**
 * Every hex value the reference kit uses (its design notes, including the heatmap ramp, and the
 * brief's list). A card that contains one of these exactly fails the render check.
 */
export const VRAJ_HEX = [
  ...VRAJ_CORE,
  "#2D46F5",
  "#FF6B1A",
  "#F4EFE6",
  "#323B18",
  "#4F5F1D",
  "#708823",
  "#97B92A",
] as const;

export const MIN_RGB_DISTANCE = 60;
