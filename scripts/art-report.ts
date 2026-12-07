import { artPath } from "../src/art/tint";
import { ART_NAMES } from "../src/art/categories";

// Prints which of the illustrations resolve to real art in public/art/ and which fall back to
// the drawn placeholders in public/art/fallback/.

async function main() {
  const rows = await Promise.all(ART_NAMES.map(async (n) => ({ n, real: (await artPath(n)).real })));
  console.log("| file | source |");
  console.log("|---|---|");
  for (const r of rows) console.log(`| ${r.n}.png | ${r.real ? "real art" : "fallback"} |`);
  const real = rows.filter((r) => r.real).length;
  console.log(`\n${real} real, ${rows.length - real} fallback`);
}

main();
