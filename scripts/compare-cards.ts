import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import sharp from "sharp";
import { hexToRgb } from "../src/design/color";
import { VRAJ_HEX } from "../src/design/palette";
import { BANNED_HEALTH, BANNED_NOVELTY, BANNED_VRAJ, containsPhrase } from "../src/lib/copy/banned";
import { copyElements, DECK_COPY } from "../src/lib/copy/deck";
import { demoStats } from "../src/lib/demo/stats";
import { targets, type Target } from "./lib/cards";

// A side-by-side quality check of the rendered deck, nothing more. For every card id it writes
// renders/compare/<id>.png with the three personas next to each other (story size; wide sizes in
// renders/compare/wide-<id>.png), so the same card can be read across very different years. It
// fails when a render contains a reference-kit hex colour or any card text contains a banned
// phrase. Run npm run render:cards first.

const HEIGHT = 960;
const GAP = 24;
/** A reference colour covering more than this share of a card's pixels fails the check. */
const MAX_VRAJ_SHARE = 0.002;

async function vrajPixels(file: string): Promise<{ hex: string; share: number }[]> {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const wanted = VRAJ_HEX.map((h) => ({ hex: h.toUpperCase(), rgb: hexToRgb(h), n: 0 }));
  const total = info.width * info.height;
  for (let i = 0; i < data.length; i += 3) {
    for (const w of wanted) if (data[i] === w.rgb[0] && data[i + 1] === w.rgb[1] && data[i + 2] === w.rgb[2]) w.n += 1;
  }
  return wanted.filter((w) => w.n / total > MAX_VRAJ_SHARE).map((w) => ({ hex: w.hex, share: w.n / total }));
}

async function sheet(files: string[], out: string, height: number) {
  const parts = await Promise.all(files.map((f) => sharp(f).resize({ height }).png().toBuffer({ resolveWithObject: true })));
  const width = parts.reduce((a, p) => a + p.info.width, 0) + GAP * (parts.length - 1);
  let left = 0;
  const composite = parts.map((p) => {
    const c = { input: p.data, left, top: 0 };
    left += p.info.width + GAP;
    return c;
  });
  await sharp({ create: { width, height, channels: 3, background: "#808080" } }).composite(composite).png().toFile(out);
}

async function main() {
  const list = targets();
  const missing = list.filter((t) => !existsSync(t.file));
  if (missing.length) {
    console.error(`${missing.length} renders not found, first ${missing[0].file}: run npm run render:cards first`);
    process.exit(1);
  }
  await rm("renders/compare", { recursive: true, force: true });
  await mkdir("renders/compare", { recursive: true });
  const problems: string[] = [];

  // Colours: no reference-kit hex in any render.
  for (const t of list) for (const v of await vrajPixels(t.file)) problems.push(`${t.file}: reference colour ${v.hex} on ${(v.share * 100).toFixed(2)}% of pixels`);

  // Words: no banned phrase in any card text, for any persona.
  for (const persona of new Set(list.map((t) => t.persona))) {
    const s = demoStats(persona as Parameters<typeof demoStats>[0]);
    for (const id of new Set(list.filter((t) => t.persona === persona).map((t) => t.id))) {
      const c = DECK_COPY[id](s);
      for (const text of [...copyElements(c), c.alt]) {
        for (const phrase of [...BANNED_VRAJ, ...BANNED_NOVELTY, ...BANNED_HEALTH]) if (containsPhrase(text, phrase)) problems.push(`${persona}/${id}: "${phrase}" in "${text}"`);
      }
    }
  }

  // Sheets: one per card id and size, personas side by side.
  const groups = new Map<string, Target[]>();
  for (const t of list) groups.set(`${t.size}:${t.id}`, [...(groups.get(`${t.size}:${t.id}`) ?? []), t]);
  let made = 0;
  for (const [key, ts] of groups) {
    const [size, id] = key.split(":");
    if (size === "og") continue;
    await sheet(ts.map((t) => t.file), `renders/compare/${size === "story" ? "" : "wide-"}${id}.png`, size === "story" ? HEIGHT : 420);
    made += 1;
  }
  console.log(`${made} side-by-side sheets written to renders/compare/`);
  for (const p of problems) console.error(p);
  console.log(problems.length ? `${problems.length} problems` : "no reference colours and no banned phrases");
  if (problems.length) process.exit(1);
}

main();
