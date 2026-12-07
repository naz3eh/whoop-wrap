// First name handling: as the profile gives it (case kept), trimmed, at most 20 characters, and
// every character must exist in the card fonts. Otherwise the cards say "you".

export const NAME_FALLBACK = "you";

/**
 * Letters that exist in all four bundled fonts (measured with opentype.js `hasChar`;
 * a unit test re-checks every one), plus space, hyphen and apostrophes. Used in the browser,
 * where the font files are not loaded. The server checks names against the fonts directly.
 */
const LOWER = [
  ..."abcdefghijklmnopqrstuvwxyz",
  ..."\u00df\u00e0\u00e1\u00e2\u00e3\u00e4\u00e5\u00e6\u00e7\u00e8\u00e9\u00ea\u00eb\u00ec\u00ed\u00ee\u00ef\u00f0\u00f1\u00f2\u00f3\u00f4\u00f5\u00f6\u00f8\u00f9\u00fa\u00fb\u00fc\u00fd\u00fe\u00ff",
  ..."\u0101\u0103\u0105\u0107\u010b\u010d\u010f\u0111\u0113\u0117\u0119\u011b\u011f\u0121\u0123\u0127\u0129\u012b\u012f\u0131\u0133\u0137\u013a\u013c\u013e\u0142\u0144\u0146\u0148\u014b\u014d\u0151\u0153\u0155\u0157\u0159\u015b\u015f\u0161\u0165\u0169\u016b\u016d\u016f\u0171\u0173\u0175\u0177\u017a\u017c\u017e",
];
/** The capitals of those letters, where a capital is a single character (not "SS" for "\u00df"). */
const UPPER = LOWER.map((c) => c.toUpperCase()).filter((c) => [...c].length === 1 && c !== c.toLowerCase() && c.toLowerCase() !== "\u0131");
const NAME_CHARS = new Set([...LOWER, ...UPPER, " ", "-", "'", "\u2019"]);

export function defaultHasGlyph(ch: string): boolean {
  return NAME_CHARS.has(ch);
}

export function sanitizeFirstName(name: string | null | undefined, hasGlyph: (ch: string) => boolean = defaultHasGlyph): string {
  if (!name) return NAME_FALLBACK;
  const clean = [...name.normalize("NFC").trim().replace(/\s+/g, " ")].slice(0, 20).join("").trim();
  if (!clean) return NAME_FALLBACK;
  for (const ch of clean) if (!hasGlyph(ch)) return NAME_FALLBACK;
  return clean;
}
