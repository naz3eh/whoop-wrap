import { describe, expect, it } from "vitest";
import { cycle, dailyYear, emptyYear, recovery, sleep, workout } from "@/test/fixtures";
import { generateSyntheticYear, DEMO_AS_OF, DEMO_PERSONAS } from "@/lib/demo/generate";
import { computeWrap, cycleDay, longestRun, pickPersona, scorePersona, sportDisplayName } from "./compute";
import { WrapStatsSchema } from "./schema";

const AS_OF = "2026-12-05T18:00:00.000Z";
const run = (raw = emptyYear(), asOf = AS_OF) => computeWrap(raw, { asOf, year: 2026 });

describe("day model", () => {
  it("keys a cycle by the local date of its midpoint", () => {
    // 22:00 to 22:00 local in New York: midpoint 10:00 local on Mar 2.
    expect(cycleDay({ start: "2026-03-02T03:00:00.000Z", end: "2026-03-03T03:00:00.000Z", timezone_offset: "-05:00" }, 0)).toBe("2026-03-02");
    // Same instants in UTC land on Mar 2 as well (midpoint 15:00Z).
    expect(cycleDay({ start: "2026-03-02T03:00:00.000Z", end: "2026-03-03T03:00:00.000Z", timezone_offset: "Z" }, 0)).toBe("2026-03-02");
    // A late-evening midpoint in UTC becomes the next day in India.
    expect(cycleDay({ start: "2026-03-02T12:00:00.000Z", end: "2026-03-03T04:00:00.000Z", timezone_offset: "+05:30" }, 0)).toBe("2026-03-03");
  });

  it("ends an open cycle at asOf", () => {
    const asOf = Date.parse("2026-12-05T18:00:00.000Z");
    expect(cycleDay({ start: "2026-12-05T04:00:00.000Z", end: null, timezone_offset: "Z" }, asOf)).toBe("2026-12-05");
  });

  it("keeps a cycle that straddles Jan 1 only if its day is inside the window", () => {
    const y = emptyYear();
    y.cycle.push(cycle({ id: 1, start: "2025-12-31T02:00:00.000Z", end: "2025-12-31T23:00:00.000Z", strain: 20 }));
    y.cycle.push(cycle({ id: 2, start: "2025-12-31T23:00:00.000Z", end: "2026-01-01T23:00:00.000Z", strain: 12 }));
    const s = run(y);
    expect(s.meta.dataStart).toBe("2026-01-01");
    expect(s.strain.peak?.strain).toBe(12);
  });

  it("joins recovery and sleep by cycle id and workouts by time", () => {
    const y = emptyYear();
    y.cycle.push(cycle({ id: 7, start: "2026-05-01T23:00:00.000Z", end: "2026-05-02T23:00:00.000Z", offset: "Z" }));
    y.recovery.push(recovery({ cycleId: 7, score: 80 }));
    y.sleep.push(sleep({ cycleId: 7, start: "2026-05-01T23:00:00.000Z", asleepMin: 480 }));
    y.workout.push(workout({ start: "2026-05-02T18:00:00.000Z", minutes: 60 }));
    const s = run(y);
    expect(s.recovery.days).toEqual([{ date: "2026-05-02", score: 80, band: "green" }]);
    expect(s.sleep.totalHours).toBe(8);
    expect(s.workouts.byMonth[4]).toBe(1);
    expect(s.strain.peak?.workoutCount).toBe(1);
  });
});

describe("months", () => {
  it("marks the opening and current months partial and excludes them from picks", () => {
    const y = dailyYear({ from: "2026-03-10", days: 200, recovery: (i) => (i < 22 ? 5 : 50 + (i % 30)), asleep: () => 420 });
    const s = run(y, "2026-09-25T12:00:00.000Z");
    expect(s.meta.monthStatus.slice(0, 2)).toEqual(["empty", "empty"]);
    expect(s.meta.monthStatus[2]).toBe("partial");
    expect(s.meta.monthStatus[3]).toBe("full");
    expect(s.meta.monthStatus[8]).toBe("partial");
    expect(s.meta.monthStatus[9]).toBe("empty");
    // March has the lowest average (the 5s) but it is partial, so it is not the low month.
    expect(s.recovery.lowMonth).not.toBe(2);
  });

  it("treats Dec 31 as a complete December for a past year", () => {
    const y = dailyYear({ from: "2026-01-01", days: 365, recovery: () => 70 });
    const s = computeWrap(y, { asOf: "2027-01-10T00:00:00.000Z", year: 2026 });
    expect(s.meta.windowEnd).toBe("2026-12-31");
    expect(s.meta.monthStatus.every((m) => m === "full")).toBe(true);
  });
});

describe("streaks", () => {
  const dates = ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05", "2026-01-06", "2026-01-07"];
  it("breaks a run on a gap and keeps the earliest of equal runs", () => {
    const ok = new Set(["2026-01-01", "2026-01-02", "2026-01-04", "2026-01-05", "2026-01-07"]);
    expect(longestRun(dates, (d) => ok.has(d))).toEqual({ length: 2, start: "2026-01-01", end: "2026-01-02" });
  });
  it("handles a single day and no days", () => {
    expect(longestRun(dates, (d) => d === "2026-01-03")).toEqual({ length: 1, start: "2026-01-03", end: "2026-01-03" });
    expect(longestRun(dates, () => false)).toEqual({ length: 0, start: null, end: null });
  });
  it("treats a missing day as a break in the green streak", () => {
    const y = dailyYear({ from: "2026-02-01", days: 10, recovery: (i) => (i === 4 ? null : 90) });
    const s = run(y);
    expect(s.streaks.green.length).toBe(5);
    expect(s.streaks.green.start).toBe("2026-02-06");
  });
  it("keeps the last 30 days of a long streak for the chart", () => {
    const y = dailyYear({ from: "2026-01-01", days: 45, recovery: () => 90 });
    const s = run(y);
    expect(s.streaks.green.length).toBe(45);
    expect(s.streaks.green.scores).toHaveLength(30);
    expect(s.streaks.green.scores[29].date).toBe("2026-02-14");
  });
});

describe("hygiene", () => {
  it("skips records that are not SCORED", () => {
    const y = emptyYear();
    y.cycle.push(cycle({ id: 1, start: "2026-04-01T23:00:00.000Z", end: "2026-04-02T23:00:00.000Z", state: "UNSCORABLE" }));
    y.recovery.push(recovery({ cycleId: 1, score: 90, state: "PENDING_SCORE" }));
    y.sleep.push(sleep({ cycleId: 1, start: "2026-04-01T23:00:00.000Z", asleepMin: 400, state: "UNSCORABLE" }));
    y.workout.push(workout({ start: "2026-04-02T12:00:00.000Z", minutes: 30, state: "PENDING_SCORE" }));
    const s = run(y);
    expect(s.strain.scoredDays).toBe(0);
    expect(s.recovery.scoredDays).toBe(0);
    expect(s.sleep.nights).toBe(0);
    expect(s.workouts.count).toBe(0);
  });

  it("skips calibrating recoveries", () => {
    const y = emptyYear();
    y.cycle.push(cycle({ id: 1, start: "2026-04-01T23:00:00.000Z", end: "2026-04-02T23:00:00.000Z" }));
    y.recovery.push(recovery({ cycleId: 1, score: 90, calibrating: true }));
    expect(run(y).recovery.scoredDays).toBe(0);
  });

  it("never counts naps toward nightly sleep", () => {
    const y = emptyYear();
    y.cycle.push(cycle({ id: 1, start: "2026-04-01T23:00:00.000Z", end: "2026-04-02T23:00:00.000Z" }));
    y.sleep.push(sleep({ cycleId: 1, start: "2026-04-01T23:00:00.000Z", asleepMin: 420 }));
    y.sleep.push(sleep({ cycleId: 1, start: "2026-04-02T14:00:00.000Z", asleepMin: 30, nap: true }));
    const s = run(y);
    expect(s.sleep.totalHours).toBe(7);
    expect(s.sleep.naps).toBe(1);
    expect(s.sleep.napMinutes).toBe(30);
  });

  it("leaves a missing metric out of averages instead of counting zero", () => {
    const y = dailyYear({ from: "2026-04-01", days: 4, recovery: (i) => (i % 2 ? null : 80), asleep: (i) => (i === 0 ? 480 : null) });
    const s = run(y);
    expect(s.recovery.avg).toBe(80);
    expect(s.sleep.avgHoursPerNight).toBe(8);
    expect(s.sleep.nights).toBe(1);
  });

  it("turns empty input into nulls, never NaN", () => {
    const s = run();
    const text = JSON.stringify(s);
    expect(text).not.toMatch(/NaN|Infinity/);
    expect(s.recovery.avg).toBeNull();
    expect(s.hrv.changePercent).toBeNull();
    expect(s.persona.id).toBe("fresh-start");
    expect(s.meta.lowData).toBe(true);
  });

  it("uses the fresh start persona under 30 scored recovery days", () => {
    const y = dailyYear({ from: "2026-04-01", days: 29, recovery: () => 95, asleep: () => 480 });
    const s = run(y);
    expect(s.persona.id).toBe("fresh-start");
    expect(s.meta.lowData).toBe(true);
  });
});

describe("hrv change", () => {
  it("compares the latest 28 scored days with the earliest 28", () => {
    const y = dailyYear({ from: "2026-01-01", days: 100, recovery: () => 60 });
    y.recovery.forEach((r, i) => (r.score!.hrv_rmssd_milli = i < 28 ? 50 : i >= 72 ? 60 : 1000));
    expect(run(y).hrv.changePercent).toBe(20);
  });
  it("compares halves when there are fewer than 56 scored days", () => {
    const y = dailyYear({ from: "2026-01-01", days: 11, recovery: () => 60 });
    // 11 days: first 5 at 40, last 5 at 30, the middle day is left out.
    y.recovery.forEach((r, i) => (r.score!.hrv_rmssd_milli = i < 5 ? 40 : i > 5 ? 30 : 999));
    expect(run(y).hrv.changePercent).toBe(-25);
  });
  it("is null with one reading", () => {
    const y = dailyYear({ from: "2026-01-01", days: 1, recovery: () => 60 });
    expect(run(y).hrv.changePercent).toBeNull();
  });
});

describe("persona", () => {
  const base = { avgRecovery: 55, greenShare: 0.3, avgDayStrain: 10, avgSleepConsistency: 60, medianOnsetHoursAfterNoon: 11, weekendWorkoutShare: 0.28, hrvChangePercent: 0 };
  it.each([
    ["recovery-machine", { avgRecovery: 82, greenShare: 0.8 }],
    ["grinder", { avgDayStrain: 17, avgRecovery: 45 }],
    ["metronome", { avgSleepConsistency: 92 }],
    ["night-owl", { medianOnsetHoursAfterNoon: 14 }],
    ["weekend-warrior", { weekendWorkoutShare: 0.7 }],
    ["comeback-kid", { hrvChangePercent: 30 }],
  ] as const)("%s wins with its inputs", (id, patch) => {
    expect(pickPersona(scorePersona({ ...base, ...patch }), 200)).toBe(id);
  });
  it("breaks ties toward the earlier type", () => {
    expect(pickPersona(scorePersona({ ...base, avgSleepConsistency: 95, medianOnsetHoursAfterNoon: 15 }), 200)).toBe("metronome");
  });
  it("damps the grinder when recovery holds up", () => {
    const s = scorePersona({ ...base, avgDayStrain: 16, avgRecovery: 70 });
    expect(s.grinder).toBeCloseTo(0.6);
  });
  it("falls back to the fresh start", () => {
    expect(pickPersona(scorePersona(base), 29)).toBe("fresh-start");
  });
});

describe("sport names", () => {
  it("turns API names into display names", () => {
    expect(sportDisplayName("functional_fitness")).toBe("Functional Fitness");
    expect(sportDisplayName("ice-hockey")).toBe("Ice Hockey");
    expect(sportDisplayName("running")).toBe("Running");
  });
});

describe("demo personas", () => {
  it.each(DEMO_PERSONAS)("%s produces stats that pass WrapStatsSchema and round-trip through JSON", (persona) => {
    const s = computeWrap(generateSyntheticYear({ persona, asOf: DEMO_AS_OF }), { asOf: DEMO_AS_OF, year: 2026 });
    const parsed = WrapStatsSchema.parse(JSON.parse(JSON.stringify(s)));
    expect(parsed).toEqual(s);
    expect(JSON.stringify(s).length).toBeLessThan(256 * 1024);
  });

  it("is deterministic", () => {
    const a = generateSyntheticYear({ persona: "sparse", asOf: DEMO_AS_OF });
    const b = generateSyntheticYear({ persona: "sparse", asOf: DEMO_AS_OF });
    expect(a).toEqual(b);
  });

  it("covers the sparse edge cases", () => {
    const raw = generateSyntheticYear({ persona: "sparse", asOf: DEMO_AS_OF });
    expect(raw.cycle.some((c) => c.score_state === "UNSCORABLE")).toBe(true);
    expect(raw.cycle.some((c) => c.score_state === "PENDING_SCORE" && !c.end)).toBe(true);
    expect(raw.recovery.some((r) => r.score?.user_calibrating)).toBe(true);
    expect(raw.sleep.some((s) => s.nap)).toBe(true);
    expect(raw.workout.some((w) => w.score && w.score.distance_meter === undefined)).toBe(true);
    const s = computeWrap(raw, { asOf: DEMO_AS_OF, year: 2026 });
    expect(s.meta.monthStatus[5]).toBe("partial");
  });

  it("gives steady a long green streak and December as a partial month", () => {
    const s = computeWrap(generateSyntheticYear({ persona: "steady", asOf: DEMO_AS_OF }), { asOf: DEMO_AS_OF, year: 2026 });
    expect(s.streaks.green.length).toBeGreaterThanOrEqual(30);
    expect(s.meta.monthStatus[11]).toBe("partial");
  });
});
