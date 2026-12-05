import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";
import { CARD_IDS } from "../src/lib/copy/build";
import { REFERENCE } from "./lib/cards";

// One side-by-side PNG per story card in renders/compare/: our card on the left, the mapped
// Vraj reference on the right, both scaled to the same height. Uses the steady persona, or the
// persona named in the first argument.

const HEIGHT = 1200;
const GAP = 24;

async function main() {
  const persona = process.argv[2] ?? "steady";
  await mkdir("renders/compare", { recursive: true });
  const missing: string[] = [];
  let made = 0;
  for (const [i, id] of CARD_IDS.entries()) {
    const ours = `renders/${persona}/story-${String(i + 1).padStart(2, "0")}-${id}.png`;
    const ref = [`design/refs/${REFERENCE[id]}`, `design/refs/year-wrap-refs/${REFERENCE[id]}`].find((f) => existsSync(f)) ?? `design/refs/${REFERENCE[id]}`;
    if (!existsSync(ours)) {
      console.error(`${ours} not found: run npm run render:cards first`);
      process.exit(1);
    }
    if (!existsSync(ref)) {
      missing.push(ref);
      continue;
    }
    const [a, b] = await Promise.all([sharp(ours).resize({ height: HEIGHT }).png().toBuffer({ resolveWithObject: true }), sharp(ref).resize({ height: HEIGHT }).png().toBuffer({ resolveWithObject: true })]);
    const width = a.info.width + GAP + b.info.width;
    await sharp({ create: { width, height: HEIGHT, channels: 3, background: "#808080" } })
      .composite([
        { input: a.data, left: 0, top: 0 },
        { input: b.data, left: a.info.width + GAP, top: 0 },
      ])
      .png()
      .toFile(`renders/compare/${String(i + 1).padStart(2, "0")}-${id}.png`);
    made += 1;
  }
  console.log(`${made} comparisons written to renders/compare/`);
  if (missing.length) {
    console.error(`reference images not found (copy them into design/refs/):\n  ${missing.join("\n  ")}`);
    process.exit(1);
  }
}

main();
