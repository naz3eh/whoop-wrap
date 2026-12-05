import { describe, expect, it } from "vitest";
import { DEMO_AS_OF, DEMO_PERSONAS, generateSyntheticYear, type Knobs } from "@/lib/demo/generate";
import { computeWrap } from "@/lib/stats";
import type { WrapStats } from "@/lib/stats/schema";
import { dailyYear, emptyYear } from "@/test/fixtures";
import { BANNED_HEALTH, BANNED_NOVELTY } from "./banned";
import { buildCopy, CARD_IDS, type CardCopy } from "./build";

const stats = (raw = emptyYear(), asOf = DEMO_AS_OF): WrapStats => computeWrap(raw, { asOf, year: 2026 });

function strings(c: CardCopy): string[] {
  return [c.head, c.label, c.hero, c.unit, c.cl, c.cr, c.la, c.lb, c.va, c.vb, c.alt, ...c.det, ...c.items.flatMap((i) => [i.value, i.label])];
}

const cases: [string, WrapStats][] = [
  ...DEMO_PERSONAS.map((p): [string, WrapStats] => [p, stats(generateSyntheticYear({ persona: p, asOf: DEMO_AS_OF }))]),
  ["empty", stats()],
  ["one day", stats(dailyYear({ from: "2026-06-01", days: 1, recovery: () => 70, asleep: () => 450 }))],
  ["one day, nothing scored", stats(dailyYear({ from: "2026-06-01", days: 1 }))],
  ["early january", computeWrap(dailyYear({ from: "2026-01-01", days: 3, recovery: () => 40, asleep: () => 300 }), { asOf: "2026-01-03T10:00:00.000Z", year: 2026 })],
];

describe.each(cases)("buildCopy: %s", (_name, s) => {
  const copy = buildCopy(s);
  const all = CARD_IDS.flatMap((id) => strings(copy[id]));

  it("has copy for all 11 cards", () => {
    expect(Object.keys(copy).sort()).toEqual([...CARD_IDS].sort());
  });

  it("never prints NaN, undefined, null or Infinity", () => {
    for (const t of all) expect(t).not.toMatch(/NaN|undefined|null|Infinity/);
  });

  it("uses no health or advice words", () => {
    for (const t of all) for (const w of BANNED_HEALTH) expect(t.toLowerCase(), `${w} in "${t}"`).not.toContain(w);
  });

  it("makes no novelty claims", () => {
    for (const t of all) for (const w of BANNED_NOVELTY) expect(t.toLowerCase(), `${w} in "${t}"`).not.toContain(w);
  });

  it("uses no em or en dashes", () => {
    for (const t of all) expect(t).not.toMatch(/[–—]/);
  });

  it("keeps headlines lowercase and at most 16 words, with 1 to 3 detail lines", () => {
    for (const id of CARD_IDS) {
      const c = copy[id];
      expect(c.head).toBe(c.head.toLowerCase().replace("whoop", "WHOOP"));
      expect(c.head.split(/\s+/).length).toBeLessThanOrEqual(16);
      expect(c.det.length).toBeGreaterThanOrEqual(1);
      expect(c.det.length).toBeLessThanOrEqual(3);
    }
  });
});

describe("persona copy", () => {
  const neutral: Partial<Knobs> = {
    recoveryMean: 55,
    recoverySd: 10,
    strainMean: 10,
    consistency: 62,
    onsetMinute: 1350,
    onsetJitter: 15,
    workoutWeekday: 0.4,
    workoutWeekend: 0.4,
    hrvTrend: 0,
    greenStreak: null,
    gapProb: 0,
    unscorableProb: 0,
    calibratingDays: 0,
    travel: null,
  };
  const users: [string, Partial<Knobs>, (s: WrapStats) => string[]][] = [
    ["recovery-machine", { recoveryMean: 84, recoverySd: 6 }, (s) => [`${Math.round(s.recovery.avg!)}%`, `${s.recovery.counts.green} green days`]],
    ["grinder", { strainMean: 17.5, strainSd: 1, recoveryMean: 45 }, (s) => [s.persona.inputs.avgDayStrain!.toFixed(1), `${Math.round(s.recovery.avg!)}%`]],
    ["metronome", { consistency: 97 }, (s) => [`${Math.round(s.sleep.avgConsistency!)}%`, `${s.sleep.nights} nights`]],
    ["night-owl", { onsetMinute: 1570 }, () => ["02:"]],
    ["weekend-warrior", { workoutWeekday: 0.03, workoutWeekend: 0.95 }, (s) => [`${Math.round(s.workouts.weekendShare! * 100)}%`, `${s.workouts.count} workouts`]],
    ["comeback-kid", { hrvTrend: 0.7 }, (s) => [`${s.hrv.changePercent} percent`, `${Math.round(s.hrv.avg!)} ms`]],
  ];
  it.each(users)("a synthetic %s user gets that persona and a because line with its numbers", (id, overrides, numbers) => {
    const s = stats(generateSyntheticYear({ persona: "steady", asOf: DEMO_AS_OF, overrides: { ...neutral, ...overrides } }));
    expect(s.persona.id).toBe(id);
    const because = buildCopy(s).persona.det[0];
    expect(because.startsWith("because: ")).toBe(true);
    for (const n of numbers(s)) expect(because).toContain(n);
  });

  it("uses the fresh start below 30 recovery days", () => {
    const s = stats(dailyYear({ from: "2026-11-01", days: 10, recovery: () => 80, asleep: () => 480 }));
    const c = buildCopy(s).persona;
    expect(c.head).toBe("the fresh start, apparently");
    expect(c.det[0]).toContain("10 scored recovery days");
  });

  it("uses neutral captions below 30 recovery days", () => {
    const s = stats(dailyYear({ from: "2026-01-01", days: 120, recovery: (i) => (i < 100 ? null : 80), asleep: (i) => 300 + (i % 60) * 4 }));
    expect(s.meta.lowData).toBe(true);
    const c = buildCopy(s).sleep;
    expect(c.cl).toBe("every night counts the same");
  });
});

describe("closing", () => {
  it("uses the first name only", () => {
    const raw = generateSyntheticYear({ persona: "grinder", asOf: DEMO_AS_OF });
    expect(buildCopy(stats(raw)).closing.head).toBe("that's a wrap on 2026, arjun");
  });
});
