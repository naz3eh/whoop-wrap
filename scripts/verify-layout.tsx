import { isWideCard } from "../src/cards/deck/meta";
import { buildDeckCard, CARDS, sizeOf, type BuiltCard, type CardSize } from "../src/cards/deck/render";
import { layoutProblems } from "../src/cards/layouts/builder";
import { STRIP_H } from "../src/cards/deck/charts";
import { WIDE_M, WIDE_MY } from "../src/cards/layouts/wide";
import { buildDeck, type DeckId, isSeriesLabel, LAYOUTS, PREFERRED_LAYOUT, sameStat, statTokens, type LayoutId, type StatToken } from "../src/lib/copy/deck";
import { demoStats } from "../src/lib/demo/stats";
import { DEMO_PERSONAS } from "../src/lib/demo/generate";

// For every card in every demo persona's deck, in the layout the deck gives it and in the
// fallback layout it gets when its neighbour shares its preferred one, and for the wide cards at
// the X and OG sizes too:
// - no two text boxes overlap or sit closer than 16 px, and none leaves the margins;
// - no chart mark crosses the side margins;
// - every month letter sits over its own month's columns;
// - a proportion strip (favourite, load, nights) is no taller than STRIP_H, 24 px;
// - no illustration's inked part covers any text or any chart mark (bars, lines, cells);
// - in the deck's own layout, no more than 30 percent of the content area under the headline is
//   empty (dead bands of 100 px or more, across the card);
// - no number appears in two text elements (the NN/MM counter, the footer date range and axis
//   ticks are scale, not stats, and are left out).
// Exits 1 on any problem.

const fallbackOf = (l: LayoutId) => LAYOUTS[(LAYOUTS.indexOf(l) + 1) % LAYOUTS.length];

function check(id: DeckId, built: BuiltCard, size: CardSize, checkEmpty: boolean): string[] {
  const dims = size === "story" ? undefined : { ...sizeOf(size), M: WIDE_M, MY: WIDE_MY };
  const out = layoutProblems(built.boxes, built.art, built.data, { fill: built.fill, checkEmpty: checkEmpty && size === "story", size: dims });
  // No chart mark (bar, cell, line, highlight) crosses the side margins.
  const M = dims?.M ?? 72;
  const W = dims?.W ?? 1080;
  for (const d of built.data) if (d.x < M - 0.5 || d.x + d.w > W - M + 0.5) out.push(`chart mark at x ${Math.round(d.x)} to ${Math.round(d.x + d.w)} crosses the ${M} px side margins`);
  // Every month letter sits over its own month's columns (or point), so a year that starts in
  // June does not spread its letters over the whole width.
  for (const t of built.monthSpans) if (t.x >= t.to || t.x + t.w <= t.from) out.push(`month letter ${t.label} at x ${Math.round(t.x)} is off its columns ${Math.round(t.from)} to ${Math.round(t.to)}`);
  // A proportion strip stays a strip: no segment taller than STRIP_H (leader lines are thin svgs).
  if (CARDS[id].strip && built.data.length) {
    const top = Math.min(...built.data.map((d) => d.y));
    for (const d of built.data.filter((d) => Math.abs(d.y - top) < 1)) if (d.h > STRIP_H) out.push(`strip segment ${Math.round(d.w)}x${Math.round(d.h)} is taller than ${STRIP_H} px`);
  }
  // The same stat (number and unit) in two text boxes; "67%" and "67 ms" are two stats.
  const seen: { t: StatToken; text: string }[] = [];
  for (const box of built.boxes) {
    if (box.axis || /^\d{2}\/\d{2}$/.test(box.text) || box.text.includes("\u2013")) continue;
    for (const t of statTokens(box.text)) {
      const first = seen.find((x) => x.text !== box.text && sameStat(x.t, t));
      if (first && !(isSeriesLabel(first.text) && isSeriesLabel(box.text))) out.push(`stat ${t.n} ${t.unit} appears in "${first.text}" and "${box.text}"`);
      else seen.push({ t, text: box.text });
    }
  }
  return out;
}

async function main() {
  let problems = 0;
  let checked = 0;
  for (const persona of DEMO_PERSONAS) {
    const stats = demoStats(persona);
    for (const { id, layout } of buildDeck(stats)) {
      const layouts = new Set<LayoutId>([layout]);
      if (!CARDS[id].gauge) layouts.add(PREFERRED_LAYOUT[id] === layout ? fallbackOf(layout) : PREFERRED_LAYOUT[id]);
      for (const l of layouts) {
        const built = await buildDeckCard(id, stats, { host: "localhost:3000", layout: l });
        checked += 1;
        // Dead space is checked in the layout the deck gives; fallbacks get every other check.
        const out = check(id, built, "story", l === layout);
        const tag = `${persona}/${id} (${l}${l === layout ? "" : ", fallback"})`;
        for (const p of out) console.log(`FAIL ${tag}: ${p}`);
        if (!out.length) console.log(`ok   ${tag}, ${built.boxes.length} text boxes`);
        problems += out.length;
      }
      if (!isWideCard(id)) continue;
      for (const size of ["x", "og"] as const) {
        const built = await buildDeckCard(id, stats, { host: "localhost:3000", size });
        checked += 1;
        const out = check(id, built, size, false);
        const tag = `${persona}/${id} (${size})`;
        for (const p of out) console.log(`FAIL ${tag}: ${p}`);
        if (!out.length) console.log(`ok   ${tag}, ${built.boxes.length} text boxes`);
        problems += out.length;
      }
    }
  }
  console.log(`\n${checked} cards checked, ${problems} problems`);
  if (problems) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
