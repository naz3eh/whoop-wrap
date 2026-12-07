import { describe, expect, it } from "vitest";
import { DEMO_AS_OF, generateSyntheticYear } from "@/lib/demo/generate";
import { demoStats } from "@/lib/demo/stats";
import { cycle, dailyYear, emptyYear, sleep } from "@/test/fixtures";
import type { RawWhoopYear, Sleep, Workout } from "@/lib/whoop/schemas";
import { computeWrap } from "./compute";
import { WrapStatsSchema } from "./schema";
import { weekStart, type BodyMeasurement } from "./training";

const AS_OF = "2026-12-05T18:00:00.000Z";
const MIN = 60_000;
const run = (raw: RawWhoopYear, body: BodyMeasurement | null = null, asOf = AS_OF) => computeWrap(raw, { asOf, year: 2026, body });

let n = 0;
function w(o: {
  start: string;
  minutes: number;
  sport?: string;
  strain?: number;
  maxHr?: number;
  zones?: number[];
  distance?: number;
  gain?: number;
  change?: number;
  recorded?: number;
  state?: Workout["score_state"];
}): Workout {
  const z = (o.zones ?? [0, 0, o.minutes, 0, 0, 0]).map((m) => m * MIN);
  const state = o.state ?? "SCORED";
  return {
    id: `w-${++n}`,
    start: o.start,
    end: new Date(Date.parse(o.start) + o.minutes * MIN).toISOString(),
    timezone_offset: "Z",
    sport_name: o.sport ?? "running",
    score_state: state,
    ...(state === "SCORED"
      ? {
          score: {
            strain: o.strain ?? 10,
            average_heart_rate: 130,
            max_heart_rate: o.maxHr ?? 170,
            kilojoule: 418.4,
            percent_recorded: o.recorded ?? 100,
            ...(o.distance !== undefined ? { distance_meter: o.distance } : {}),
            ...(o.gain !== undefined ? { altitude_gain_meter: o.gain } : {}),
            ...(o.change !== undefined ? { altitude_change_meter: o.change } : {}),
            zone_durations: {
              zone_zero_milli: z[0],
              zone_one_milli: z[1],
              zone_two_milli: z[2],
              zone_three_milli: z[3],
              zone_four_milli: z[4],
              zone_five_milli: z[5],
            },
          },
        }
      : {}),
  };
}

const year = (...workouts: Workout[]): RawWhoopYear => ({ ...emptyYear(), workout: workouts });

describe("training: empty and single cases", () => {
  it("has nulls and empty lists with zero workouts, never NaN", () => {
    const s = run(emptyYear());
    const t = s.training;
    expect(JSON.stringify(t)).not.toMatch(/NaN|Infinity/);
    expect(t.sports).toEqual([]);
    expect(t.favourite).toEqual({ bySessions: null, byMinutes: null, agree: false, runnerUp: null, topWeekday: null });
    expect(t.totals).toEqual({ sessions: 0, minutes: 0, activeDays: 0, kcal: 0, avgSessionMinutes: null, avgStrain: null, cycleKcal: null, recordedAverage: null });
    expect(t.categories).toEqual([]);
    expect(t.lifting.has).toBe(false);
    expect(t.lifting.shareOfMinutes).toBeNull();
    expect(t.hardest).toBeNull();
    expect(t.weeks).toEqual([]);
    expect(t.busiestWeek).toBeNull();
    expect(t.busiestMonth).toBeNull();
  });

  it("handles one workout", () => {
    const t = run(year(w({ start: "2026-05-06T07:00:00.000Z", minutes: 45, sport: "Running", strain: 12.5, distance: 8000 }))).training;
    expect(t.totals.sessions).toBe(1);
    expect(t.totals.minutes).toBe(45);
    expect(t.totals.kcal).toBeCloseTo(100);
    expect(t.favourite.bySessions?.key).toBe("running");
    expect(t.favourite.agree).toBe(true);
    expect(t.favourite.runnerUp).toBeNull();
    expect(t.favourite.topWeekday).toEqual({ weekday: 2, count: 1 });
    expect(t.hardest?.strain).toBe(12.5);
    expect(t.busiestWeek?.weekStart).toBe("2026-05-04");
    expect(t.lifting.has).toBe(false);
  });
});

describe("training: counting rule and favourites", () => {
  it("leaves sauna and meditation out of totals and favourites, but not out of the hardest pick", () => {
    const t = run(
      year(
        w({ start: "2026-03-02T07:00:00.000Z", minutes: 30, sport: "running" }),
        w({ start: "2026-03-03T07:00:00.000Z", minutes: 20, sport: "sauna", strain: 15 }),
        w({ start: "2026-03-04T07:00:00.000Z", minutes: 20, sport: "sauna" }),
        w({ start: "2026-03-05T07:00:00.000Z", minutes: 15, sport: "Meditation" }),
      ),
    ).training;
    expect(t.sports.map((s) => s.key)).toEqual(["running"]);
    expect(t.totals.sessions).toBe(1);
    expect(t.favourite.bySessions?.key).toBe("running");
    expect(t.hardest?.key).toBe("sauna");
  });

  it("counts heart-rate zones over the same workouts as the totals, so sauna and meditation zones stay out", () => {
    const s = run(
      year(
        w({ start: "2026-03-02T07:00:00.000Z", minutes: 30, sport: "running", zones: [0, 5, 10, 10, 5, 0] }),
        w({ start: "2026-03-03T07:00:00.000Z", minutes: 20, sport: "sauna", zones: [0, 0, 20, 0, 0, 0] }),
        w({ start: "2026-03-05T07:00:00.000Z", minutes: 15, sport: "Meditation", zones: [15, 0, 0, 0, 0, 0] }),
      ),
    );
    const z = s.training.zones;
    expect(z.workouts).toBe(1);
    expect(z.workouts).toBe(s.training.totals.sessions);
    expect(z.totalMinutes).toBeCloseTo(30, 6);
    expect(z.minutes.map((m) => Math.round(m))).toEqual([0, 5, 10, 10, 5, 0]);
    expect(z.hardMinutes).toBeCloseTo(5, 6);
  });

  it("breaks ties by minutes, then key, and flags when sessions and minutes disagree", () => {
    const t = run(
      year(
        w({ start: "2026-04-06T07:00:00.000Z", minutes: 30, sport: "yoga" }),
        w({ start: "2026-04-07T07:00:00.000Z", minutes: 30, sport: "yoga" }),
        w({ start: "2026-04-08T07:00:00.000Z", minutes: 40, sport: "cycling" }),
        w({ start: "2026-04-09T07:00:00.000Z", minutes: 20, sport: "cycling" }),
        w({ start: "2026-04-10T07:00:00.000Z", minutes: 150, sport: "rowing" }),
      ),
    ).training;
    // yoga and cycling both have 2 sessions; cycling has more minutes.
    expect(t.sports.map((s) => s.key)).toEqual(["cycling", "yoga", "rowing"]);
    expect(t.favourite.bySessions?.key).toBe("cycling");
    expect(t.favourite.byMinutes?.key).toBe("rowing");
    expect(t.favourite.agree).toBe(false);
    expect(t.favourite.runnerUp?.key).toBe("yoga");
  });

  it("orders equal sessions and minutes by key", () => {
    const t = run(year(w({ start: "2026-04-06T07:00:00.000Z", minutes: 30, sport: "tennis" }), w({ start: "2026-04-07T07:00:00.000Z", minutes: 30, sport: "boxing" }))).training;
    expect(t.sports.map((s) => s.key)).toEqual(["boxing", "tennis"]);
  });

  it("normalises sport names before grouping", () => {
    const t = run(
      year(
        w({ start: "2026-04-06T07:00:00.000Z", minutes: 30, sport: "Strength Trainer" }),
        w({ start: "2026-04-07T07:00:00.000Z", minutes: 30, sport: "strength_trainer" }),
      ),
    ).training;
    expect(t.sports).toHaveLength(1);
    expect(t.sports[0]).toMatchObject({ key: "strength-trainer", name: "Strength Trainer", category: "lift", sessions: 2 });
  });
});

describe("training: hardest, lifting, weeks and months", () => {
  it("gives a strain tie to the earlier start", () => {
    const t = run(
      year(
        w({ start: "2026-06-10T18:00:00.000Z", minutes: 30, sport: "running", strain: 17 }),
        w({ start: "2026-06-10T07:00:00.000Z", minutes: 30, sport: "boxing", strain: 17 }),
      ),
    ).training;
    expect(t.hardest?.key).toBe("boxing");
  });

  it("picks the hardest session from those with at least 90 percent recorded", () => {
    const t = run(
      year(
        w({ start: "2026-06-10T07:00:00.000Z", minutes: 30, strain: 19, recorded: 70 }),
        w({ start: "2026-06-11T07:00:00.000Z", minutes: 30, strain: 15, recorded: 95 }),
      ),
    ).training;
    expect(t.hardest?.strain).toBe(15);
  });

  it("falls back to every session when none reach 90 percent recorded", () => {
    const t = run(
      year(
        w({ start: "2026-06-10T07:00:00.000Z", minutes: 30, strain: 19, recorded: 70 }),
        w({ start: "2026-06-11T07:00:00.000Z", minutes: 30, strain: 15, recorded: 80 }),
      ),
    ).training;
    expect(t.hardest?.strain).toBe(19);
    expect(t.hardest?.percentRecorded).toBe(70);
  });

  it("computes maxHrShare from the body max, and null without one", () => {
    const raw = year(w({ start: "2026-06-10T07:00:00.000Z", minutes: 30, maxHr: 180, strain: 15 }));
    expect(run(raw, { heightMeter: 1.7, weightKilogram: 70, maxHeartRate: 200 }).training.hardest?.maxHrShare).toBeCloseTo(0.9);
    expect(run(raw, null).training.hardest?.maxHrShare).toBeNull();
  });

  it("builds lifting from the lift category only", () => {
    const t = run(
      year(
        w({ start: "2026-02-02T07:00:00.000Z", minutes: 60, sport: "weightlifting", zones: [0, 10, 20, 10, 15, 5] }),
        w({ start: "2026-02-03T07:00:00.000Z", minutes: 40, sport: "functional_fitness" }),
        w({ start: "2026-02-04T07:00:00.000Z", minutes: 100, sport: "running" }),
      ),
    ).training;
    expect(t.lifting.has).toBe(true);
    expect(t.lifting.sessions).toBe(2);
    expect(t.lifting.minutes).toBe(100);
    expect(t.lifting.hardMinutes).toBe(20);
    expect(t.lifting.shareOfMinutes).toBe(0.5);
    expect(t.lifting.weekly).toEqual([{ weekStart: "2026-02-02", minutes: 100 }]);
  });

  it("sets lifting.has false with no lift sessions", () => {
    expect(run(year(w({ start: "2026-02-02T07:00:00.000Z", minutes: 60, sport: "yoga" }))).training.lifting.has).toBe(false);
  });

  it("finds the busiest week (ties go earlier) and skips partial months for the busiest month", () => {
    const raw = dailyYear({ from: "2026-03-20", days: 120, recovery: () => 60 });
    raw.workout.push(
      // March is partial (data starts Mar 20) and has the most minutes.
      w({ start: "2026-03-23T07:00:00.000Z", minutes: 300 }),
      w({ start: "2026-04-06T07:00:00.000Z", minutes: 60 }),
      w({ start: "2026-04-13T07:00:00.000Z", minutes: 60 }),
      w({ start: "2026-05-04T07:00:00.000Z", minutes: 90 }),
    );
    const t = run(raw, null, "2026-07-10T12:00:00.000Z").training;
    expect(t.busiestWeek?.weekStart).toBe("2026-03-23");
    expect(t.busiestMonth).toEqual({ month: 3, minutes: 120, sessions: 2 });
    expect(weekStart("2026-03-29")).toBe("2026-03-23");
  });
});

describe("distance and climb", () => {
  it("counts only sessions that carry the field", () => {
    const s = run(
      year(
        w({ start: "2026-05-04T07:00:00.000Z", minutes: 60, sport: "running", distance: 10_000, gain: 50, change: -3 }),
        w({ start: "2026-05-05T07:00:00.000Z", minutes: 60, sport: "running", distance: 5_000 }),
        w({ start: "2026-05-06T07:00:00.000Z", minutes: 60, sport: "cycling", gain: 80 }),
        w({ start: "2026-05-07T07:00:00.000Z", minutes: 60, sport: "yoga" }),
      ),
    );
    expect(s.distance.totalMeter).toBe(15_000);
    expect(s.distance.sessionCount).toBe(2);
    expect(s.distance.has).toBe(false);
    expect(s.distance.longest).toMatchObject({ key: "running", meter: 10_000 });
    expect(s.climb.totalGainMeter).toBe(130);
    expect(s.climb.sessionCount).toBe(2);
    expect(s.climb.has).toBe(false);
    expect(s.training.sports.find((x) => x.key === "yoga")).toMatchObject({ distanceMeter: null, gainMeter: null });
  });

  it("attaches altitude change only to the biggest climb", () => {
    const s = run(
      year(
        w({ start: "2026-05-04T07:00:00.000Z", minutes: 60, gain: 40, change: 12 }),
        w({ start: "2026-05-05T07:00:00.000Z", minutes: 60, gain: 90 }),
      ),
    );
    expect(s.climb.biggest).toMatchObject({ gainMeter: 90, changeMeter: null });
  });

  it("meets the minimum with 5 sessions and enough metres", () => {
    const ws = Array.from({ length: 5 }, (_, i) => w({ start: `2026-05-0${i + 4}T07:00:00.000Z`, minutes: 40, distance: 2_500, gain: 30 }));
    const s = run(year(...ws));
    expect(s.distance.has).toBe(true);
    expect(s.climb.has).toBe(true);
  });
});

describe("steps", () => {
  const days = (count: number, steps: (i: number) => number | null) => {
    const raw = dailyYear({ from: "2026-02-01", days: count });
    raw.cycle.forEach((c, i) => (c.step_count = steps(i)));
    return raw;
  };
  it("has no card when every step_count is null", () => {
    const s = run(days(60, () => null));
    expect(s.steps.has).toBe(false);
    expect(s.steps.daysWithCount).toBe(0);
    expect(s.steps.dailyAverage).toBeNull();
    expect(s.steps.peakDay).toBeNull();
  });
  it("counts 30 or more non-null days and leaves nulls out of the average", () => {
    const s = run(days(40, (i) => (i < 32 ? 1000 * (i + 1) : null)));
    expect(s.steps.has).toBe(true);
    expect(s.steps.daysWithCount).toBe(32);
    expect(s.steps.dailyAverage).toBe(16_500);
    expect(s.steps.peakDay).toEqual({ date: "2026-03-04", count: 32_000 });
    expect(s.steps.monthly[1].daysWithCount).toBe(28);
  });
});

function withScore(sl: Sleep, patch: (sc: NonNullable<Sleep["score"]>) => void): Sleep {
  patch(sl.score!);
  return sl;
}

describe("nights and sleep need", () => {
  it("averages each field over the nights that have it", () => {
    const raw = dailyYear({ from: "2026-03-01", days: 20, asleep: () => 420 });
    raw.sleep = raw.sleep.map((sl, i) =>
      withScore(sl, (sc) => {
        if (i % 2) delete sc.sleep_efficiency_percentage;
        else sc.sleep_efficiency_percentage = 90;
        if (i < 15) sc.respiratory_rate = 15;
      }),
    );
    const s = run(raw);
    expect(s.nights.has).toBe(true);
    expect(s.nights.avgEfficiency).toBe(90);
    expect(s.nights.efficiencyNights).toBe(10);
    expect(s.nights.avgRespiratoryRate).toBe(15);
    expect(s.nights.respiratoryNights).toBe(15);
    expect(s.nights.avgInBedMinutes).toBe(440);
    expect(s.nights.stageShare).toEqual({ rem: 0.25, sws: 0.25, light: 0.5 });
  });

  it("sums the four need components per night and reports nap relief as positive minutes", () => {
    const raw = dailyYear({ from: "2026-03-01", days: 14, asleep: () => 420 });
    raw.sleep = raw.sleep.map((sl) =>
      withScore(sl, (sc) => {
        sc.sleep_needed = { baseline_milli: 450 * MIN, need_from_sleep_debt_milli: 30 * MIN, need_from_recent_strain_milli: 20 * MIN, need_from_recent_nap_milli: -10 * MIN };
      }),
    );
    const s = run(raw).sleepNeed;
    expect(s.has).toBe(true);
    expect(s.avgTotalNeedMinutes).toBe(490);
    expect(s.avgNapReliefMinutes).toBe(10);
    expect(s.componentShare).toEqual({ baseline: 450 / 510, debt: 30 / 510, strain: 20 / 510, nap: 10 / 510 });
  });

  it("reports zero nap relief when the nap component is zero", () => {
    const raw = dailyYear({ from: "2026-03-01", days: 3, asleep: () => 420 });
    const s = run(raw).sleepNeed;
    expect(s.avgNapReliefMinutes).toBe(0);
    expect(s.has).toBe(false);
  });

  it("counts naps separately and never as nights", () => {
    const raw = emptyYear();
    raw.cycle.push(cycle({ id: 1, start: "2026-04-01T23:00:00.000Z", end: "2026-04-02T23:00:00.000Z" }));
    raw.sleep.push(sleep({ cycleId: 1, start: "2026-04-01T23:00:00.000Z", asleepMin: 420 }));
    raw.sleep.push(sleep({ cycleId: 1, start: "2026-04-02T14:00:00.000Z", asleepMin: 30, nap: true }));
    const s = run(raw);
    expect(s.nights.count).toBe(1);
    expect(s.sleepNeed.napCount).toBe(1);
    expect(s.sleepNeed.napMinutes).toBe(30);
  });
});

describe("heart, vitals and the body record", () => {
  it("leaves out vitals on a year without SpO2 or skin temperature", () => {
    const s = run(dailyYear({ from: "2026-01-01", days: 60, recovery: () => 60 }));
    expect(s.vitals).toMatchObject({ has: false, avgSpo2: null, spo2Nights: 0, avgSkinTempC: null, skinNights: 0, monthlySpo2: [], monthlySkinTemp: [] });
  });

  it("shows vitals when one of the two metrics has 14 nights", () => {
    const raw = dailyYear({ from: "2026-01-01", days: 20, recovery: () => 60 });
    raw.recovery.forEach((r, i) => (r.score!.spo2_percentage = 95 + (i % 3)));
    const s = run(raw);
    expect(s.vitals.has).toBe(true);
    expect(s.vitals.spo2Nights).toBe(20);
    expect(s.vitals.skinNights).toBe(0);
    expect(s.vitals.monthlySpo2[0].month).toBe(0);
  });

  it("keeps heart rate without a body record, with no shares", () => {
    const raw = dailyYear({ from: "2026-01-01", days: 20, recovery: () => 60 });
    raw.workout.push(w({ start: "2026-01-05T07:00:00.000Z", minutes: 30, maxHr: 182 }));
    const s = run(raw, null);
    expect(s.heart).toMatchObject({ has: true, cycles: 20, bodyMaxHr: null, avgCycleHr: 70, peakCycleMaxHr: 150, peakCycleMaxShare: null, peakWorkoutMaxHr: 182, peakWorkoutMaxShare: null, avgRestingHr: 55 });
    const withBody = run(raw, { heightMeter: 1.8, weightKilogram: 80, maxHeartRate: 200 });
    expect(withBody.heart.peakWorkoutMaxShare).toBeCloseTo(0.91);
    expect(withBody.heart.peakCycleMaxShare).toBeCloseTo(0.75);
  });

  it("never puts weight or height into the stats", () => {
    const s = run(dailyYear({ from: "2026-01-01", days: 5, recovery: () => 60 }), { heightMeter: 1.734, weightKilogram: 77.7, maxHeartRate: 191 });
    const text = JSON.stringify(s);
    expect(text).not.toContain("77.7");
    expect(text).not.toContain("1.734");
    expect(text).not.toMatch(/weight|height/i);
  });
});

describe("monthly HRV band and resting heart rate", () => {
  it("keeps each month's lowest and highest daily HRV", () => {
    const raw = dailyYear({ from: "2026-01-01", days: 40, recovery: () => 60 });
    const s = run(raw);
    expect(s.hrv.monthlyBand[0]).toEqual({ low: 50, high: 80 });
    expect(s.hrv.monthlyBand[1]).toEqual({ low: 81, high: 89 });
    expect(s.hrv.monthlyBand[2]).toBeNull();
  });

  it("compares the first and last complete months of resting heart rate", () => {
    const raw = dailyYear({ from: "2026-01-01", days: 120, recovery: () => 60 });
    raw.recovery.forEach((r, i) => (r.score!.resting_heart_rate = i < 31 ? 60 : 55));
    const s = run(raw, null, "2026-05-20T12:00:00.000Z");
    expect(s.restingHr.startMonth).toBe(0);
    expect(s.restingHr.endMonth).toBe(3);
    expect(s.restingHr.change).toBe(-5);
  });
});

describe("demo personas", () => {
  it("round-trips the new objects through the schema", () => {
    for (const p of ["steady", "grinder", "sparse"] as const) {
      const s = demoStats(p);
      expect(WrapStatsSchema.parse(JSON.parse(JSON.stringify(s)))).toEqual(s);
    }
  });

  it("gives each persona its own nap relief, from the naps it actually took", () => {
    const need = (["steady", "grinder", "sparse"] as const).map((p) => demoStats(p).sleepNeed);
    expect(new Set(need.map((n) => n.avgNapReliefMinutes!.toFixed(1))).size).toBe(3);
    expect(new Set(need.map((n) => n.napNights)).size).toBe(3);
    for (const n of need) {
      expect(n.napNights).toBeGreaterThan(0);
      expect(n.napNights).toBeLessThanOrEqual(n.napCount);
      expect(n.avgReliefAfterNapMinutes!).toBeGreaterThan(n.avgNapReliefMinutes!);
    }
  });

  it("gives each persona its own sleep stage split", () => {
    const shares = (["steady", "grinder", "sparse"] as const).map((p) => demoStats(p).sleep.stageShare!);
    const rounded = shares.map((x) => `${Math.round(x.rem * 100)}/${Math.round(x.deep * 100)}`);
    expect(new Set(rounded).size).toBe(3);
  });

  it("covers the training and skip cases", () => {
    const steady = demoStats("steady");
    const grinder = demoStats("grinder");
    const sparse = demoStats("sparse");
    expect(steady.training.lifting.has).toBe(true);
    expect(grinder.training.lifting.sessions).toBeGreaterThan(steady.training.lifting.sessions);
    // Grinder's top-strain session was 84 percent recorded, so the pick passes over it.
    expect(grinder.training.hardest?.percentRecorded).toBeGreaterThanOrEqual(90);
    expect(steady.training.hardest?.percentRecorded).toBe(100);
    expect(sparse.training.lifting.has).toBe(false);
    expect(sparse.heart.bodyMaxHr).toBeNull();
    expect(sparse.steps.has).toBe(false);
    expect(sparse.vitals.has).toBe(false);
    expect(steady.steps.has && steady.distance.has && steady.climb.has && steady.vitals.has).toBe(true);
    for (const s of [steady, grinder]) expect(s.training.sports.some((x) => x.key === "sauna" || x.key === "meditation")).toBe(false);
    const raw = generateSyntheticYear({ persona: "grinder", asOf: DEMO_AS_OF });
    expect(raw.workout.some((x) => x.sport_name === "sauna")).toBe(true);
    expect(raw.workout.some((x) => x.sport_name === "strength_trainer")).toBe(true);
  });

  it("leaves weekly lists inside the schema limits", () => {
    const s = demoStats("grinder");
    expect(s.training.weeks.length).toBeLessThanOrEqual(53);
    expect(s.distance.weekly.length).toBeLessThanOrEqual(53);
  });
});
