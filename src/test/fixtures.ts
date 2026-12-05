import type { Cycle, RawWhoopYear, Recovery, ScoreState, Sleep, Workout } from "@/lib/whoop/schemas";

// Minimal record builders for unit tests. Shapes follow the v2 API.

const MIN = 60_000;
let uid = 0;
const id = () => `00000000-0000-4000-8000-${String(++uid).padStart(12, "0")}`;

export function cycle(o: { id: number; start: string; end?: string | null; offset?: string; strain?: number; kj?: number; state?: ScoreState }): Cycle {
  const state = o.state ?? "SCORED";
  return {
    id: o.id,
    start: o.start,
    ...(o.end ? { end: o.end } : {}),
    timezone_offset: o.offset ?? "Z",
    score_state: state,
    ...(state === "SCORED"
      ? { score: { strain: o.strain ?? 10, kilojoule: o.kj ?? 8368, average_heart_rate: 70, max_heart_rate: 150 } }
      : {}),
  };
}

export function recovery(o: { cycleId: number; score: number; hrv?: number; calibrating?: boolean; state?: ScoreState }): Recovery {
  const state = o.state ?? "SCORED";
  return {
    cycle_id: o.cycleId,
    sleep_id: id(),
    score_state: state,
    ...(state === "SCORED"
      ? { score: { user_calibrating: o.calibrating ?? false, recovery_score: o.score, resting_heart_rate: 55, hrv_rmssd_milli: o.hrv ?? 60 } }
      : {}),
  };
}

export function sleep(o: { cycleId: number; start: string; asleepMin: number; offset?: string; nap?: boolean; state?: ScoreState; consistency?: number }): Sleep {
  const state = o.state ?? "SCORED";
  const startMs = Date.parse(o.start);
  const light = o.asleepMin * 0.5;
  const deep = o.asleepMin * 0.25;
  const rem = o.asleepMin - light - deep;
  return {
    id: id(),
    cycle_id: o.cycleId,
    start: o.start,
    end: new Date(startMs + (o.asleepMin + 20) * MIN).toISOString(),
    timezone_offset: o.offset ?? "Z",
    nap: o.nap ?? false,
    score_state: state,
    ...(state === "SCORED"
      ? {
          score: {
            stage_summary: {
              total_in_bed_time_milli: (o.asleepMin + 20) * MIN,
              total_awake_time_milli: 20 * MIN,
              total_no_data_time_milli: 0,
              total_light_sleep_time_milli: light * MIN,
              total_slow_wave_sleep_time_milli: deep * MIN,
              total_rem_sleep_time_milli: rem * MIN,
              sleep_cycle_count: 4,
              disturbance_count: 5,
            },
            sleep_needed: { baseline_milli: 0, need_from_sleep_debt_milli: 0, need_from_recent_strain_milli: 0, need_from_recent_nap_milli: 0 },
            sleep_performance_percentage: 90,
            sleep_consistency_percentage: o.consistency ?? 80,
          },
        }
      : {}),
  };
}

export function workout(o: { start: string; minutes: number; sport?: string; offset?: string; state?: ScoreState; distanceM?: number; zonesMin?: number[] }): Workout {
  const state = o.state ?? "SCORED";
  const z = (o.zonesMin ?? [0, 0, o.minutes, 0, 0, 0]).map((m) => m * MIN);
  return {
    id: id(),
    start: o.start,
    end: new Date(Date.parse(o.start) + o.minutes * MIN).toISOString(),
    timezone_offset: o.offset ?? "Z",
    sport_name: o.sport ?? "running",
    score_state: state,
    ...(state === "SCORED"
      ? {
          score: {
            strain: 10,
            average_heart_rate: 130,
            max_heart_rate: 170,
            kilojoule: 1255.2,
            percent_recorded: 100,
            ...(o.distanceM !== undefined ? { distance_meter: o.distanceM } : {}),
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

export function emptyYear(): RawWhoopYear {
  return { firstName: "test", cycle: [], recovery: [], sleep: [], workout: [] };
}

/**
 * A simple run of daily cycles in UTC: cycle n starts at 23:00 on day n-1 and ends at 23:00 on
 * day n, so its day is day n.
 */
export function dailyYear(o: { from: string; days: number; recovery?: (i: number) => number | null; asleep?: (i: number) => number | null; strain?: (i: number) => number }): RawWhoopYear {
  const y = emptyYear();
  const base = Date.parse(`${o.from}T00:00:00.000Z`);
  for (let i = 0; i < o.days; i++) {
    const start = new Date(base + (i - 1) * 86_400_000 + 23 * 3_600_000).toISOString();
    const end = new Date(base + i * 86_400_000 + 23 * 3_600_000).toISOString();
    const cid = 1000 + i;
    y.cycle.push(cycle({ id: cid, start, end, strain: o.strain?.(i) ?? 10 }));
    const r = o.recovery?.(i);
    if (r !== undefined && r !== null) y.recovery.push(recovery({ cycleId: cid, score: r, hrv: 50 + i }));
    const a = o.asleep?.(i);
    if (a !== undefined && a !== null) y.sleep.push(sleep({ cycleId: cid, start, asleepMin: a }));
  }
  return y;
}
