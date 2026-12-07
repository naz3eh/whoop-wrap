import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { targets } from "./lib/cards";
import { withServer } from "./lib/server";

// Renders every demo persona's deck (story size) and its wide cards (X and OG) by calling the
// real card route, so the files are exactly what users get. Old renders are cleared first, so a
// card that leaves the deck leaves renders/ too.

async function main() {
  const list = targets();
  for (const p of new Set(list.map((t) => t.persona))) await rm(`renders/${p}`, { recursive: true, force: true });
  await withServer(async (base) => {
    let done = 0;
    const queue = [...list];
    const worker = async () => {
      for (let t = queue.shift(); t; t = queue.shift()) {
        const res = await fetch(`${base}/api/card/${t.id}?demo=${t.persona}&size=${t.size}`);
        if (!res.ok || res.headers.get("content-type") !== "image/png") throw new Error(`${t.file}: HTTP ${res.status}`);
        await mkdir(path.dirname(t.file), { recursive: true });
        await writeFile(t.file, Buffer.from(await res.arrayBuffer()));
        done += 1;
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    console.log(`rendered ${done} cards into renders/`);
  });
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
