import { describe, expect, it } from "vitest";
import { contrast, hexToRgb } from "./color";
import { cardColors, GROUNDS, MIN_RGB_DISTANCE, PALETTE, RECOVERY_BANDS, TEXT_ON, VRAJ_CORE, VRAJ_HEX, type ColorName } from "./palette";

const rgbDistance = (a: string, b: string) => {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

const ALL = { ...PALETTE, recoveryRed: RECOVERY_BANDS.red, recoveryAmber: RECOVERY_BANDS.amber, recoveryGreen: RECOVERY_BANDS.green };

describe("palette", () => {
  it("keeps every colour at least 60 RGB units from the reference kit", () => {
    for (const [name, hex] of Object.entries(ALL)) {
      for (const v of VRAJ_CORE) expect(rgbDistance(hex, v), `${name} ${hex} vs ${v}`).toBeGreaterThanOrEqual(MIN_RGB_DISTANCE);
    }
  });

  it("never reuses a reference hex exactly", () => {
    const ours = new Set(Object.values(ALL).map((h) => h.toUpperCase()));
    for (const v of VRAJ_HEX) expect(ours.has(v.toUpperCase()), v).toBe(false);
  });

  it("reaches WCAG AA for text and muted text on every ground", () => {
    for (const g of GROUNDS) {
      const c = cardColors(g, "gold");
      expect(contrast(c.fg, c.ground), `${TEXT_ON[g]} on ${g}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.muted, c.ground), `muted on ${g}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gives chart accents 3:1 against the grounds they are used on", () => {
    const pairs: [(typeof GROUNDS)[number], ColorName][] = [
      ["iron", "gold"],
      ["chalk", "plate"],
      ["plum", "gold"],
      ["plate", "bone"],
      ["teal", "ink"],
      ["gold", "ink"],
      ["iron", "teal"],
      ["plum", "teal"],
      ["chalk", "ink"],
    ];
    for (const [g, a] of pairs) expect(contrast(PALETTE[a], PALETTE[g]), `${a} on ${g}`).toBeGreaterThanOrEqual(3);
  });

  it("keeps the derived card colours clear of the reference hex values", () => {
    for (const g of GROUNDS) {
      const c = cardColors(g, "gold");
      for (const hex of [c.muted, c.rule, c.tone]) for (const v of VRAJ_HEX) expect(hex.toUpperCase()).not.toBe(v);
    }
  });
});
