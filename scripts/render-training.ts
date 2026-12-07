import { mkdir, rm, writeFile } from "node:fs/promises";
import { buildDeck } from "../src/lib/copy/deck";
import { DEMO_PERSONAS } from "../src/lib/demo/generate";
import { demoStats } from "../src/lib/demo/stats";

// Renders every demo persona's full training-first deck through the real card route of a running
// server (`npm run dev`) into renders/training/<persona>/<NN>-<id>.png, in deck order.

const BASE = process.env.CARD_BASE_URL ?? "http://localhost:3000";

async function main() {
  for (const p of DEMO_PERSONAS) {
    const dir = `renders/training/${p}`;
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    const deck = buildDeck(demoStats(p));
    for (const [i, { id, layout }] of deck.entries()) {
      const res = await fetch(`${BASE}/api/card/${id}?demo=${p}`);
      if (!res.ok) throw new Error(`${p}/${id}: HTTP ${res.status}`);
      const file = `${dir}/${String(i + 1).padStart(2, "0")}-${id}.png`;
      await writeFile(file, Buffer.from(await res.arrayBuffer()));
      console.log(`${file} (${layout})`);
    }
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
