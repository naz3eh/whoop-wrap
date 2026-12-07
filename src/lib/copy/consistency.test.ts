import { describe, expect, it } from "vitest";
import { sportNameLower } from "@/art/categories";
import { buildDeckCard } from "@/cards/deck/render";
import { DEMO_AS_OF, DEMO_PERSONAS, generateSyntheticYear, syntheticBody } from "@/lib/demo/generate";
import { computeWrap } from "@/lib/stats";
import type { WrapStats } from "@/lib/stats/schema";
import { addDays, weekdayIndex } from "@/lib/stats/time";
import { buildDeck, DECK_COPY, numberTokens, type DeckCopy, type DeckId } from "./deck";
import { fmtInt } from "./format";

// Numbers that one card states and another repeats or depends on must agree across the deck.

const persona = (p: (typeof DEMO_PERSONAS)[number]): WrapStats =>
  computeWrap(generateSyntheticYear({ persona: p, asOf: DEMO_AS_OF }), { asOf: DEMO_AS_OF, year: 2026, body: syntheticBody(p) });

const all = (c: DeckCopy) => [c.hero, c.heroUnit, c.head, ...c.strip.flat().map((x) => `${x.value} ${x.label}`), ...c.rows.flat().map((x) => `${x.value} ${x.label}`), ...(c.grid ?? []).map((x) => `${x.value} ${x.label}`), ...Object.values(c.chart), c.foot ?? ""].join(" | ");
const hoursIn = (text: string, label: RegExp) => {
  const m = text.match(label);
  return m ? Number(m[1].replace(/,/g, "")) : null;
};
const monday = (d: string) => addDays(d, -weekdayIndex(d));
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "nov 9" or "oct 5" in a text, as an ISO date in the wrap year. */
const dateIn = (text: string, year: number) => {
  const m = text.toLowerCase().match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[\s ]+(\d{1,2})\b/);
  return m ? `${year}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}` : null;
};

describe.each(DEMO_PERSONAS)("deck consistency: %s", (p) => {
  const s = persona(p);
  const deck = buildDeck(s).map((d) => d.id);
  const copy = (id: DeckId) => DECK_COPY[id](s);
  const t = s.training;

  it("counts the same workouts on every training card", () => {
    // The stats: sports, categories, lifting and zones all come from the same counted workouts.
    expect(t.sports.reduce((a, x) => a + x.sessions, 0)).toBe(t.totals.sessions);
    expect(t.categories.reduce((a, x) => a + x.sessions, 0)).toBe(t.totals.sessions);
    expect(t.categories.reduce((a, x) => a + x.minutes, 0)).toBeCloseTo(t.totals.minutes, 6);
    expect(t.categories.find((c) => c.category === "lift")?.sessions ?? 0).toBe(t.lifting.sessions);
    expect(t.zones.workouts).toBeLessThanOrEqual(t.totals.sessions);
    // Zone durations are rounded per zone, so they may run a fraction of a minute over.
    expect(t.zones.totalMinutes).toBeLessThanOrEqual(t.totals.minutes + 1);

    // The cards: the workout count reads the same wherever it is printed.
    const n = fmtInt(t.totals.sessions);
    if (deck.includes("load")) expect(copy("load").head).toContain(`${n} sessions`);
    if (deck.includes("summary") && copy("summary").head.includes("workouts")) expect(copy("summary").head).toContain(`${n} workouts`);
    if (deck.includes("zones") && t.zones.workouts === t.totals.sessions) expect(all(copy("zones"))).toContain(`${n} workouts with heart-rate zones`);
  });

  it("prints the same training hours on load, zones and summary", () => {
    const hours = deck.includes("load") ? copy("load").hero : null;
    if (!hours) return;
    if (deck.includes("zones") && Math.abs(t.zones.totalMinutes - t.totals.minutes) < 1) expect(hoursIn(copy("zones").head, /([\d,.]+)\s*workout hours/)).toBe(Number(hours.replace(/,/g, "")));
    if (deck.includes("summary")) expect(all(copy("summary"))).toContain(`${hours} h of training`);
  });

  it("splits the load hours into lifting and the rest so the printed numbers add up", () => {
    if (!deck.includes("load") || !deck.includes("lifting")) return;
    const total = Number(copy("load").hero.replace(/,/g, ""));
    const lift = Number(copy("lifting").hero.replace(/,/g, ""));
    const rest = hoursIn(all(copy("load")), /([\d,.]+) h of cardio and sport/);
    expect(rest).not.toBeNull();
    expect(Math.round((lift + rest!) * 10)).toBe(Math.round(total * 10));
  });

  it("highlights the bar of the week the card's text names", async () => {
    const cases: [DeckId, (c: DeckCopy) => string | null][] = [
      ["week", () => t.busiestWeek?.weekStart ?? null],
      ["distance", (c) => dateIn(all(c), s.meta.year)],
      ["climb", (c) => dateIn(c.rows.flat().find((r) => r.label.startsWith("top week"))?.label ?? "", s.meta.year)],
      ["lifting", (c) => dateIn(c.strip.flat().map((x) => `${x.value} ${x.label}`).join(" "), s.meta.year)],
    ];
    for (const [id, named] of cases) {
      if (!deck.includes(id)) continue;
      const built = await buildDeckCard(id, s, { host: "test" });
      const date = named(built.copy);
      expect(date, `${id} names a date`).not.toBeNull();
      expect(built.highlightWeek, `${id}: highlight`).toBe(monday(date!));
    }
  });

  it("states a difference that matches the rounded numbers on the card", () => {
    if (deck.includes("sleepneed")) {
      const c = copy("sleepneed");
      const m = c.head.match(/slept ([\d.]+), (?:an? )?([\d.]+) hours? (gap|more)/);
      if (m) {
        const diff = Number(c.hero) - Number(m[1]);
        expect(Math.abs(diff).toFixed(1)).toBe(m[2]);
        expect(m[3]).toBe(diff > 0 ? "gap" : "more");
      }
    }
    if (deck.includes("hrv")) {
      const c = copy("hrv");
      const m = c.head.match(/HRV (up|down) (\d+) ms from (\w+) to (\w+)/);
      if (m) {
        const mi = (name: string) => ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"].indexOf(name);
        const a = Math.round(s.hrv.monthlyMean[mi(m[3])]!);
        const z = Math.round(s.hrv.monthlyMean[mi(m[4])]!);
        expect(Math.abs(z - a)).toBe(Number(m[2]));
        expect(m[1]).toBe(z > a ? "up" : "down");
      }
    }
  });

  it("computes every shown sum from the rounded values the labels display", () => {
    const labelMin = (chart: Record<string, string>, z: number) => {
      const m = chart[`z${z}`]?.match(/^Z\d ([\d.,]+)(m|h)$/);
      return m ? { n: Number(m[1].replace(/,/g, "")), unit: m[2] } : null;
    };
    if (deck.includes("hardest")) {
      const c = DECK_COPY.hardest(s);
      const [z4, z5] = [labelMin(c.chart, 4), labelMin(c.chart, 5)];
      const stat = c.strip.flat().find((x) => x.label === "in Z4 and Z5");
      if (stat && z4 && z5) expect(Number(stat.value.replace(/ min$/, "")), "hardest Z4 + Z5").toBe(z4.n + z5.n);
    }
    if (deck.includes("zones")) {
      const c = DECK_COPY.zones(s);
      const [z4, z5] = [labelMin(c.chart, 4), labelMin(c.chart, 5)];
      if (z4 && z5) {
        const h = (x: { n: number; unit: string }) => (x.unit === "h" ? x.n : x.n / 60);
        expect(c.hero, "zones hero is Z4 + Z5 as labelled").toBe((h(z4) + h(z5)).toFixed(1));
      }
    }
  });

  it('says "most of it" only about a part over half of the whole', () => {
    if (deck.includes("zones")) {
      const z = s.training.zones;
      const share = z.minutes[z.peakZone!] / z.totalMinutes;
      if (share <= 0.5) expect(DECK_COPY.zones(s).head).toContain(`Z${z.peakZone} the biggest at ${Math.round(share * 100)}%`);
      else expect(DECK_COPY.zones(s).head).toContain(`most of it in Z${z.peakZone}`);
    }
    if (deck.includes("distance")) {
      const d = s.distance;
      if (d.sports[0].meter / d.totalMeter <= 0.5) expect(DECK_COPY.distance(s).head).not.toContain("most of it");
    }
  });

  it("names every load group by what is in it and counts sessions a week over calendar weeks", () => {
    const c = DECK_COPY.load(s);
    s.training.categories.forEach((cat, i) => {
      const inGroup = s.training.sports.filter((sp) => sp.category === cat.category && sp.sessions > 0);
      if (inGroup.length === 1) expect(c.chart[`cat${i}`], cat.category).toBe(sportNameLower(inGroup[0].name));
      if (cat.category === "run" && inGroup.length > 1) expect(c.chart[`cat${i}`]).toBe("on foot");
    });
    const weeks = (Date.parse(s.meta.windowEnd) - Date.parse(s.meta.dataStart!)) / 86_400_000 / 7 + 1 / 7;
    const row = c.rows.find((r) => r.label === "sessions a week");
    expect(row?.value).toBe((s.training.totals.sessions / weeks).toFixed(1));
  });

  it("draws the slept line on the sleep-need chart whenever the card names it", async () => {
    if (!deck.includes("sleepneed")) return;
    const built = await buildDeckCard("sleepneed", s, { host: "localhost" });
    if (built.copy.chart.slept) expect(built.boxes.some((b) => b.text === built.copy.chart.slept)).toBe(true);
  });

  it("never states the same stat on two neighbouring cards", () => {
    // A stat is a number with the word that follows it ("57 resting", "18% of").
    const stats = (id: DeckId) => {
      const c = copy(id);
      const texts = [`${c.hero} ${c.heroUnit}`, c.head, ...c.strip.flat().map((x) => `${x.value} ${x.label}`), ...c.rows.flat().map((x) => `${x.value} ${x.label}`), ...(c.grid ?? []).map((x) => `${x.value} ${x.label}`)];
      const out = new Set<string>();
      for (const text of texts) {
        for (const n of numberTokens(text)) {
          const after = text.slice(text.indexOf(n) + n.length).trim().split(/[\s,]+/)[0]?.replace(/^h$/, "hours").replace(/^min$/, "minutes") ?? "";
          out.add(`${n} ${after}`);
        }
      }
      return out;
    };
    for (let i = 1; i < deck.length; i++) {
      const a = stats(deck[i - 1]);
      const shared = [...stats(deck[i])].filter((x) => a.has(x));
      expect(shared, `${deck[i - 1]} and ${deck[i]}`).toEqual([]);
    }
  });
});

describe("demo personas differ where real people would", () => {
  const stats = DEMO_PERSONAS.map((p) => [p, persona(p)] as const);

  it("gives every persona with a vitals card its own SpO2 and skin temperature", () => {
    const shown = stats.filter(([, s]) => s.vitals.has);
    expect(shown.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < shown.length; i++) {
      for (let j = i + 1; j < shown.length; j++) {
        const [a, sa] = shown[i];
        const [b, sb] = shown[j];
        // As printed on the card: one decimal each.
        expect(sa.vitals.avgSpo2!.toFixed(1), `${a} and ${b} SpO2`).not.toBe(sb.vitals.avgSpo2!.toFixed(1));
        expect(sa.vitals.avgSkinTempC!.toFixed(1), `${a} and ${b} skin temperature`).not.toBe(sb.vitals.avgSkinTempC!.toFixed(1));
      }
    }
  });
});

describe("nap relief comes from each persona's own naps", () => {
  it("differs between personas with naps", () => {
    const relief = DEMO_PERSONAS.map((p) => persona(p).sleepNeed.avgReliefAfterNapMinutes).filter((r): r is number => r !== null).map((r) => Math.round(r));
    expect(relief.length).toBeGreaterThanOrEqual(2);
    expect(new Set(relief).size, `relief ${relief.join(", ")}`).toBe(relief.length);
  });
});
