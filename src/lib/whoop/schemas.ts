import { z } from "zod";

// Zod schemas for the WHOOP API v2 records this site reads. Checked against
// docs/whoop-openapi.json. `score` is optional (only SCORED records carry it) and
// unknown extra fields are allowed so new API fields never break a wrap.

export const ScoreStateSchema = z.enum(["SCORED", "PENDING_SCORE", "UNSCORABLE"]);
export type ScoreState = z.infer<typeof ScoreStateSchema>;

const isoDateTime = z.string().min(10);
const tzOffset = z.string().regex(/^(Z|[+-]\d{2}:\d{2})$/);

export const CycleScoreSchema = z.looseObject({
  strain: z.number(),
  kilojoule: z.number(),
  average_heart_rate: z.number(),
  max_heart_rate: z.number(),
});

export const CycleSchema = z.looseObject({
  id: z.number().int(),
  start: isoDateTime,
  end: isoDateTime.nullish(),
  timezone_offset: tzOffset,
  score_state: ScoreStateSchema,
  score: CycleScoreSchema.nullish(),
  step_count: z.number().int().nullish(),
});
export type Cycle = z.infer<typeof CycleSchema>;

export const RecoveryScoreSchema = z.looseObject({
  user_calibrating: z.boolean(),
  recovery_score: z.number(),
  resting_heart_rate: z.number(),
  hrv_rmssd_milli: z.number(),
  spo2_percentage: z.number().nullish(),
  skin_temp_celsius: z.number().nullish(),
});

export const RecoverySchema = z.looseObject({
  cycle_id: z.number().int(),
  sleep_id: z.string(),
  score_state: ScoreStateSchema,
  score: RecoveryScoreSchema.nullish(),
});
export type Recovery = z.infer<typeof RecoverySchema>;

export const SleepStageSummarySchema = z.looseObject({
  total_in_bed_time_milli: z.number(),
  total_awake_time_milli: z.number(),
  total_no_data_time_milli: z.number(),
  total_light_sleep_time_milli: z.number(),
  total_slow_wave_sleep_time_milli: z.number(),
  total_rem_sleep_time_milli: z.number(),
  sleep_cycle_count: z.number(),
  disturbance_count: z.number(),
});

export const SleepNeededSchema = z.looseObject({
  baseline_milli: z.number(),
  need_from_sleep_debt_milli: z.number(),
  need_from_recent_strain_milli: z.number(),
  need_from_recent_nap_milli: z.number(),
});

export const SleepScoreSchema = z.looseObject({
  stage_summary: SleepStageSummarySchema,
  sleep_needed: SleepNeededSchema,
  respiratory_rate: z.number().nullish(),
  sleep_performance_percentage: z.number().nullish(),
  sleep_consistency_percentage: z.number().nullish(),
  sleep_efficiency_percentage: z.number().nullish(),
});

export const SleepSchema = z.looseObject({
  id: z.string(),
  cycle_id: z.number().int(),
  start: isoDateTime,
  end: isoDateTime,
  timezone_offset: tzOffset,
  nap: z.boolean(),
  score_state: ScoreStateSchema,
  score: SleepScoreSchema.nullish(),
});
export type Sleep = z.infer<typeof SleepSchema>;

export const ZoneDurationsSchema = z.looseObject({
  zone_zero_milli: z.number(),
  zone_one_milli: z.number(),
  zone_two_milli: z.number(),
  zone_three_milli: z.number(),
  zone_four_milli: z.number(),
  zone_five_milli: z.number(),
});

export const WorkoutScoreSchema = z.looseObject({
  strain: z.number(),
  average_heart_rate: z.number(),
  max_heart_rate: z.number(),
  kilojoule: z.number(),
  percent_recorded: z.number(),
  distance_meter: z.number().nullish(),
  altitude_gain_meter: z.number().nullish(),
  altitude_change_meter: z.number().nullish(),
  zone_durations: ZoneDurationsSchema.nullish(),
});

export const WorkoutSchema = z.looseObject({
  id: z.string(),
  start: isoDateTime,
  end: isoDateTime,
  timezone_offset: tzOffset,
  sport_name: z.string(),
  score_state: ScoreStateSchema,
  score: WorkoutScoreSchema.nullish(),
});
export type Workout = z.infer<typeof WorkoutSchema>;

// Only first_name is read. The email and last name are never parsed or kept.
export const ProfileSchema = z.looseObject({ first_name: z.string() }).transform((p) => ({ first_name: p.first_name }));

/** UserBodyMeasurement, renamed to the site's camelCase shape. */
export const BodySchema = z
  .looseObject({ height_meter: z.number().positive(), weight_kilogram: z.number().positive(), max_heart_rate: z.number().int().positive() })
  .transform((b) => ({ heightMeter: b.height_meter, weightKilogram: b.weight_kilogram, maxHeartRate: b.max_heart_rate }));

export const RESOURCES = ["cycle", "recovery", "sleep", "workout"] as const;
export type Resource = (typeof RESOURCES)[number];
export const ResourceSchema = z.enum(RESOURCES);

export const RECORD_SCHEMAS = {
  cycle: CycleSchema,
  recovery: RecoverySchema,
  sleep: SleepSchema,
  workout: WorkoutSchema,
} as const;

export type RecordOf<R extends Resource> = z.infer<(typeof RECORD_SCHEMAS)[R]>;

export function pageSchema<R extends Resource>(resource: R) {
  return z.object({
    records: z.array(RECORD_SCHEMAS[resource]),
    next_token: z.string().nullish(),
  });
}

export type Page<R extends Resource> = { records: RecordOf<R>[]; next_token?: string | null };

export interface RawWhoopYear {
  firstName: string | null;
  cycle: Cycle[];
  recovery: Recovery[];
  sleep: Sleep[];
  workout: Workout[];
}
