import { existsSync, statSync } from "node:fs";
import sharp from "sharp";
import { CARD_PALETTES } from "../src/cards/tokens";
import { SIZES } from "../src/cards/sizes";
import type { CardId } from "../src/lib/copy/build";
import { targets } from "./lib/cards";

// Checks every rendered PNG: right dimensions, not empty, and flat ground colour in the margins
// and the bottom strip (80 px on stories, 48 on X and OG), so no gradient or stray shape.

function hex(rgb: number[]): string {
  return `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

async function check(file: string, id: CardId, size: "story" | "x" | "og"): Promise<string[]> {
  const errors: string[] = [];
  if (!existsSync(file)) return [`${file}: missing`];
  if (statSync(file).size < 5_000) errors.push(`${file}: suspiciously small`);
  const s = SIZES[size];
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== s.W || info.height !== s.H) return [`${file}: ${info.width}x${info.height}, expected ${s.W}x${s.H}`];
  const bg = CARD_PALETTES[id].bg.toUpperCase();
  const px = (x: number, y: number) => {
    const i = (y * info.width + x) * 3;
    return hex([data[i], data[i + 1], data[i + 2]]);
  };
  const bottom = size === "story" ? 80 : 48;
  const inset = s.M - 6;
  const samples: [number, number, string][] = [];
  for (let y = 0; y < s.H; y += 4) {
    for (let x = 0; x < inset; x += 4) samples.push([x, y, "left margin"]);
    const inHero = y >= 150 && y <= s.heroBottom + 2;
    if (!inHero) for (let x = s.W - inset; x < s.W; x += 4) samples.push([x, y, "right margin"]);
  }
  for (let y = s.H - bottom; y < s.H; y += 2) for (let x = 0; x < s.W; x += 6) samples.push([x, y, "bottom strip"]);
  for (let y = 0; y < 24; y += 2) for (let x = 0; x < s.W; x += 6) samples.push([x, y, "top strip"]);
  // Bricolage hero glyphs and the closing circle may sit left of the margin only by design
  // inside the hero zone; anything else is a defect.
  let bad = 0;
  let first = "";
  for (const [x, y, where] of samples) {
    const c = px(x, y);
    if (c !== bg) {
      bad += 1;
      if (!first) first = `${where} (${x},${y}) is ${c}, ground ${bg}`;
    }
  }
  if (bad) errors.push(`${file}: ${bad} off-ground pixels, first at ${first}`);
  // Not empty: something other than the ground colour must cover a fair share of the card.
  let ink = 0;
  for (let y = 0; y < s.H; y += 8) for (let x = 0; x < s.W; x += 8) if (px(x, y) !== bg) ink += 1;
  if (ink < 200) errors.push(`${file}: looks empty`);
  return errors;
}

async function main() {
  const list = targets();
  const results = await Promise.all(list.map((t) => check(t.file, t.id as CardId, t.size)));
  const errors = results.flat();
  for (const e of errors) console.error(e);
  console.log(`${list.length - results.filter((r) => r.length).length} of ${list.length} renders pass`);
  if (errors.length) process.exit(1);
}

main();
