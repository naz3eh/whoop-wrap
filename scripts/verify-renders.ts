import { existsSync, statSync } from "node:fs";
import sharp from "sharp";
import { CARD_GROUND } from "../src/cards/deck/meta";
import { sizeOf } from "../src/cards/deck/render";
import { PALETTE } from "../src/design/palette";
import { targets } from "./lib/cards";

// Checks every rendered PNG: the right dimensions, not empty, and the card's own ground colour in
// the top and bottom edge strips (the footer sits above the bottom one), so no gradient, stray
// shape or clipped element reaches the edge.

function hex(rgb: number[]): string {
  return `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

async function check(t: ReturnType<typeof targets>[number]): Promise<string[]> {
  const { file, id, size } = t;
  if (!existsSync(file)) return [`${file}: missing (run npm run render:cards)`];
  const errors: string[] = [];
  if (statSync(file).size < 5_000) errors.push(`${file}: suspiciously small`);
  const s = sizeOf(size);
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== s.W || info.height !== s.H) return [`${file}: ${info.width}x${info.height}, expected ${s.W}x${s.H}`];
  const bg = PALETTE[CARD_GROUND[id]].toUpperCase();
  const px = (x: number, y: number) => {
    const i = (y * info.width + x) * 3;
    return hex([data[i], data[i + 1], data[i + 2]]);
  };
  // The poster's art may bleed off the top of a story card, so the top strip is checked only
  // where no art can sit: the X and OG sizes and the 24 px band of the other story layouts.
  const strips: [number, number, string][] = [[s.H - (size === "story" ? 40 : 10), s.H, "bottom strip"]];
  if (size !== "story" || id !== "favourite") strips.push([0, 24, "top strip"]);
  let bad = 0;
  let first = "";
  for (const [y0, y1, where] of strips) {
    for (let y = y0; y < y1; y += 2) {
      for (let x = 0; x < s.W; x += 6) {
        const c = px(x, y);
        if (c !== bg && !bad++) first = `${where} (${x},${y}) is ${c}, ground ${bg}`;
      }
    }
  }
  if (bad) errors.push(`${file}: ${bad} off-ground pixels, first at ${first}`);
  // Not empty: something other than the ground must cover a fair share of the card.
  let ink = 0;
  for (let y = 0; y < s.H; y += 8) for (let x = 0; x < s.W; x += 8) if (px(x, y) !== bg) ink += 1;
  if (ink < 200) errors.push(`${file}: looks empty`);
  return errors;
}

async function main() {
  const list = targets();
  const results = await Promise.all(list.map(check));
  const errors = results.flat();
  for (const e of errors) console.error(e);
  console.log(`${list.length - results.filter((r) => r.length).length} of ${list.length} renders pass`);
  if (errors.length) process.exit(1);
}

main();
