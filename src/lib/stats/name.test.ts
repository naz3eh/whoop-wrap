import { readFileSync } from "node:fs";
import path from "node:path";
import opentype from "opentype.js";
import { describe, expect, it } from "vitest";
import { defaultHasGlyph, sanitizeFirstName } from "./name";

const load = (f: string) => {
  const b = readFileSync(path.join(process.cwd(), "src/assets/fonts", f));
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const fonts = ["Inter-Medium.ttf", "Inter-Bold.ttf", "BricolageCond-ExtraBold.ttf"].map(load);
const hasGlyph = (ch: string) => fonts.every((f) => f.hasChar(ch));

describe("first name", () => {
  it("lowercases, trims and truncates to 20 characters", () => {
    expect(sanitizeFirstName("  Maya ", hasGlyph)).toBe("maya");
    expect(sanitizeFirstName("Bartholomew-Alexander-Maximilian", hasGlyph)).toBe("bartholomew-alexande");
  });
  it("falls back to 'you' for empty names and missing glyphs", () => {
    expect(sanitizeFirstName("", hasGlyph)).toBe("you");
    expect(sanitizeFirstName(null, hasGlyph)).toBe("you");
    expect(sanitizeFirstName("李华", hasGlyph)).toBe("you");
    expect(sanitizeFirstName("Zoë 😀", hasGlyph)).toBe("you");
  });
  it("keeps accented Latin names", () => {
    expect(sanitizeFirstName("Renée", hasGlyph)).toBe("renée");
    expect(sanitizeFirstName("Łukasz", hasGlyph)).toBe("łukasz");
  });
  it("only allows characters in the browser set that both fonts really have", () => {
    for (let c = 0x20; c <= 0x2019; c++) {
      const ch = String.fromCodePoint(c);
      if (defaultHasGlyph(ch)) expect(hasGlyph(ch), `U+${c.toString(16)}`).toBe(true);
    }
  });
});
