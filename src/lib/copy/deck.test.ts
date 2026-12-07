import { describe, expect, it } from "vitest";
import { buildDeckCard, isBuiltDeckCard } from "@/cards/deck/render";
import { DEMO_AS_OF, DEMO_PERSONAS, generateSyntheticYear, syntheticBody } from "@/lib/demo/generate";
import { computeWrap } from "@/lib/stats";
import type { WrapStats } from "@/lib/stats/schema";
import { dailyYear, emptyYear } from "@/test/fixtures";
import { BANNED_HEALTH, BANNED_LIFTING, BANNED_NOVELTY, BANNED_VITALS, BANNED_VRAJ, containsPhrase } from "./banned";
import { buildDeck, cardAvailable, isSeriesLabel, sameStat, statTokens, type StatToken, copyElements, DECK_COPY, DECK_IDS, LAYOUTS, NumberLedger, numberTokens, PREFERRED_LAYOUT, type DeckCopy, type DeckId } from "./deck";

const persona = (p: (typeof DEMO_PERSONAS)[number]): WrapStats =>
  computeWrap(generateSyntheticYear({ persona: p, asOf: DEMO_AS_OF }), { asOf: DEMO_AS_OF, year: 2026, body: syntheticBody(p) });

const noWorkouts = computeWrap(dailyYear({ from: "2026-02-01", days: 60, recovery: () => 60, asleep: () => 420, strain: (i) => 8 + (i % 9) }), { asOf: DEMO_AS_OF, year: 2026 });

const cases: [string, WrapStats][] = [...DEMO_PERSONAS.map((p): [string, WrapStats] => [p, persona(p)]), ["no workouts", noWorkouts]];

function copiesOf(s: WrapStats): [DeckId, DeckCopy][] {
  const deck = buildDeck(s).map((d) => d.id);
  return (Object.keys(DECK_COPY) as DeckId[]).filter((id) => deck.includes(id)).map((id) => [id, DECK_COPY[id](s)]);
}

const strings = (c: DeckCopy) => [...copyElements(c), c.alt];

describe.each(cases)("deck copy: %s", (_name, s) => {
  const copies = copiesOf(s);

  it("has copy for at least one built card", () => {
    expect(copies.length).toBeGreaterThan(0);
  });

  it("never repeats a stat (the same number in the same unit) across the text elements of a card", () => {
    for (const [id, c] of copies) {
      const seen: { t: StatToken; el: string }[] = [];
      for (const el of copyElements(c)) {
        for (const t of statTokens(el)) {
          const prev = seen.find((x) => x.el !== el && sameStat(x.t, t));
          // Members of one series (zone labels) may share a value; nothing else may.
          const repeat = prev !== undefined && !(isSeriesLabel(prev.el) && isSeriesLabel(el));
          expect(repeat, `${id}: ${t.n} ${t.unit} in "${prev?.el}" and "${el}"`).toBe(false);
          seen.push({ t, el });
        }
      }
    }
  });

  it("fills the summary grid with six stats when the year has them all", () => {
    const sum = copies.find(([id]) => id === "summary")?.[1];
    if (!sum || s.recovery.avg === null || s.hrv.avg === null || !s.training.favourite.bySessions || !s.training.hardest || s.sleep.avgHoursPerNight === null) return;
    expect(sum.grid?.map((g) => g.label)).toEqual(["of training", "favourite", "average recovery", "asleep a night", "average HRV", "strain, the hardest session"]);
  });

  it("labels every heart-rate zone with its time", () => {
    for (const [id, c] of copies) {
      if (id !== "zones" && id !== "hardest") continue;
      const mins = id === "zones" ? s.training.zones.minutes : s.training.hardest!.zoneMinutes;
      mins.forEach((m, z) => {
        if (m > 0) expect(c.chart[`z${z}`], `${id} Z${z}`).toMatch(new RegExp(`^Z${z} [\\d.]+(m|h)$`));
      });
    }
  });

  it("puts a number in every headline and keeps it lowercase, apart from labels like Z2, HRV and SpO2", () => {
    const labels = /\b(Z\d|HRV|SpO2|REM|[A-Z][A-Z0-9]+)\b/g;
    for (const [id, c] of copies) {
      expect(/\d/.test(c.head), `${id}: ${c.head}`).toBe(true);
      const plain = c.head.replace(labels, "");
      expect(plain, `${id}: ${c.head}`).toBe(plain.toLowerCase());
    }
  });

  it("never prints NaN, undefined, null, Infinity or a dash", () => {
    for (const [, c] of copies) for (const t of strings(c)) expect(t).not.toMatch(/NaN|undefined|null|Infinity|[–—]/);
  });

  it("uses none of the banned words or phrases", () => {
    for (const [id, c] of copies) {
      for (const t of strings(c)) {
        for (const w of BANNED_HEALTH) expect(t.toLowerCase(), `${id}: ${w} in "${t}"`).not.toContain(w);
        for (const w of BANNED_NOVELTY) expect(t.toLowerCase(), `${id}: ${w} in "${t}"`).not.toContain(w);
        for (const w of BANNED_LIFTING) expect(containsPhrase(t, w), `${id}: ${w} in "${t}"`).toBe(false);
        for (const w of BANNED_VRAJ) expect(containsPhrase(t, w), `${id}: ${w} in "${t}"`).toBe(false);
      }
    }
  });

  it("keeps vitals copy descriptive", () => {
    for (const [id, c] of copies) if (id === "vitals") for (const t of strings(c)) for (const w of BANNED_VITALS) expect(containsPhrase(t, w), `${w} in "${t}"`).toBe(false);
  });

  it("never shows a weight or a height", () => {
    const weightOrHeight = /\d\s*(kg|kilograms?|lbs?|pounds?)\b|\d\s*(m|metres?|meters?|cm)\s+tall|\bheight\b|\bweigh(s|t|ed)?\b/i;
    for (const [id, c] of copies) for (const t of strings(c)) expect(weightOrHeight.test(t), `${id}: "${t}"`).toBe(false);
  });
});

describe("rendered text boxes", () => {
  it.each(DEMO_PERSONAS)("%s: no weight or height on any built card", async (p) => {
    const s = persona(p);
    const body = syntheticBody(p);
    const deck = buildDeck(s).map((d) => d.id);
    for (const id of deck.filter(isBuiltDeckCard)) {
      const { boxes } = await buildDeckCard(id, s, { host: "localhost:3000" });
      for (const box of boxes) {
        expect(box.text).not.toMatch(/\d\s*(kg|lbs?|pounds?)\b|\bheight\b|\bweigh(s|t|ed)?\b/i);
        if (body) {
          expect(box.text).not.toContain(`${body.weightKilogram} `);
          expect(box.text).not.toContain(`${body.heightMeter} m`);
        }
      }
    }
  });
});

describe("zero workouts", () => {
  it("swaps in the strain day card and names it honestly", () => {
    const deck = buildDeck(noWorkouts).map((d) => d.id);
    expect(deck[0]).toBe("strainday");
    expect(deck).not.toContain("favourite");
    expect(deck).not.toContain("hardest");
    const c = DECK_COPY.strainday(noWorkouts);
    expect(c.head).toContain("no logged workout, all-day strain");
    expect(strings(c).join(" ")).not.toContain("0 workouts that day");
    expect(strings(c).join(" ")).not.toContain("the longest");
  });
});

describe("hardest session footnote", () => {
  it("appears when under 90 percent of heart rate was recorded and not at 100", () => {
    // Every session under 90 percent: the pick falls back to all of them and says so.
    const raw = generateSyntheticYear({ persona: "grinder", asOf: DEMO_AS_OF });
    for (const w of raw.workout) if (w.score) w.score.percent_recorded = 84;
    const low = computeWrap(raw, { asOf: DEMO_AS_OF, year: 2026, body: syntheticBody("grinder") });
    expect(low.training.hardest!.percentRecorded).toBe(84);
    expect(DECK_COPY.hardest(low).foot).toBe("84 percent of this session's heart rate was recorded");
    expect(DECK_COPY.hardest(persona("grinder")).foot).toBeNull();
    expect(DECK_COPY.hardest(persona("steady")).foot).toBeNull();
  });

  it("uses the share of max heart rate only when a body max exists", () => {
    expect(DECK_COPY.hardest(persona("steady")).strip.some((i) => i.label === "of your max")).toBe(true);
    expect(DECK_COPY.hardest(persona("sparse")).strip.some((i) => i.label === "of your max")).toBe(false);
  });
});

describe("numbers", () => {
  it("tokenises numbers but not labels like Z4", () => {
    expect(numberTokens("1,234 kcal, 18.7 strain, Z4 and Z5, 12.0")).toEqual(["1234", "18.7", "12"]);
  });

  it("tells stats apart by unit, not by digits", () => {
    const [pct, ms] = [statTokens("67% average recovery")[0], statTokens("67 ms average HRV")[0]];
    expect(sameStat(pct, ms)).toBe(false);
    expect(sameStat(statTokens("247 h of training")[0], statTokens("247 hours of training")[0])).toBe(true);
    expect(sameStat(statTokens("201 days with training")[0], statTokens("on 201 days")[0])).toBe(true);
    // A bare number could be any stat, so it clashes with every unit.
    expect(sameStat(statTokens("67")[0], pct)).toBe(true);
    expect(statTokens("on nov 9, 81 ms")).toEqual([{ n: "81", unit: "ms" }]);
    const L = new NumberLedger();
    L.fixed("67%");
    expect(L.optional("67 ms average HRV")).toBe("67 ms average HRV");
    expect(L.optional("67% of nights")).toBeNull();
  });

  it("drops a strip slot whose candidates all repeat a number", () => {
    const L = new NumberLedger();
    L.fixed("42 sessions");
    expect(L.slots([[{ value: "42", label: "days" }], [{ value: "42", label: "x" }, { value: "7", label: "y" }]])).toEqual([{ value: "7", label: "y" }]);
    expect(L.parts(["first 7", "second 7", "third 9"], ", ")).toBe("first 7, third 9");
  });
});

describe("deck", () => {
  it("never puts the same layout on neighbouring cards", () => {
    for (const [, s] of cases) {
      const deck = buildDeck(s);
      for (let i = 1; i < deck.length; i++) expect(deck[i].layout).not.toBe(deck[i - 1].layout);
      for (const d of deck) expect(LAYOUTS).toContain(d.layout);
    }
  });

  it("skips cards whose data falls short", () => {
    const sparse = persona("sparse");
    const ids = buildDeck(sparse).map((d) => d.id);
    for (const id of ["lifting", "distance", "climb", "steps", "vitals"] as DeckId[]) expect(ids).not.toContain(id);
    expect(ids).toContain("favourite");
    expect(cardAvailable("sleepneed", sparse)).toBe(true);
  });

  it("gives every card a preferred layout", () => {
    for (const id of DECK_IDS) expect(LAYOUTS).toContain(PREFERRED_LAYOUT[id]);
  });

  it("counts empty input as no deck at all", () => {
    expect(buildDeck(computeWrap(emptyYear(), { asOf: DEMO_AS_OF, year: 2026 }))).toEqual([]);
  });
});
