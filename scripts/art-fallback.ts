import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ART_NAMES } from "../src/art/categories";

// Rasterises the hand-drawn fallback illustrations in src/art/fallback/*.svg to
// public/art/fallback/<name>.png at 1536 x 1536, black on white.

const SRC = path.join(process.cwd(), "src/art/fallback");
const OUT = path.join(process.cwd(), "public/art/fallback");

async function main() {
  await mkdir(OUT, { recursive: true });
  for (const name of ART_NAMES) {
    const svg = await readFile(path.join(SRC, `${name}.svg`));
    await sharp(svg, { density: 144 }).resize(1536, 1536).flatten({ background: "#ffffff" }).greyscale().png().toFile(path.join(OUT, `${name}.png`));
    console.log(`public/art/fallback/${name}.png`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
