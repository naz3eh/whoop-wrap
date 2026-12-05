import { describe, expect, it } from "vitest";
import spec from "../../../docs/whoop-openapi.json";
import { CycleSchema, ProfileSchema, RecoverySchema, SleepSchema, WorkoutSchema, pageSchema } from "./schemas";

type Json = Record<string, unknown>;
const schemas = (spec as unknown as { components: { schemas: Record<string, Json> } }).components.schemas;

/** Builds an example object from the `example` values in the OpenAPI file, following $refs. */
function example(name: string): Json {
  const s = schemas[name] as { properties: Record<string, Json> };
  const out: Json = {};
  for (const [k, v] of Object.entries(s.properties)) {
    if (typeof v.$ref === "string") out[k] = example(v.$ref.split("/").pop()!);
    else if (v.example !== undefined) out[k] = v.example;
  }
  return out;
}

describe("zod schemas against docs/whoop-openapi.json", () => {
  it("accept the example records", () => {
    expect(CycleSchema.safeParse(example("Cycle")).success).toBe(true);
    expect(RecoverySchema.safeParse(example("Recovery")).success).toBe(true);
    expect(SleepSchema.safeParse(example("Sleep")).success).toBe(true);
    expect(WorkoutSchema.safeParse(example("WorkoutV2")).success).toBe(true);
  });

  it("cover every required field the spec lists for the records used", () => {
    const shapes: [string, object][] = [
      ["Cycle", CycleSchema.shape],
      ["Recovery", RecoverySchema.shape],
      ["Sleep", SleepSchema.shape],
      ["WorkoutV2", WorkoutSchema.shape],
    ];
    const ignored = new Set(["user_id", "created_at", "updated_at"]);
    for (const [name, shape] of shapes) {
      const required = (schemas[name].required as string[]).filter((f) => !ignored.has(f));
      for (const f of required) expect(Object.keys(shape), `${name}.${f}`).toContain(f);
    }
  });

  it("accept unknown extra fields and a missing score", () => {
    const c = { ...example("Cycle"), brand_new_field: 1, score_state: "PENDING_SCORE" } as Json;
    delete c.score;
    delete c.end;
    expect(CycleSchema.safeParse(c).success).toBe(true);
  });

  it("reject a malformed record", () => {
    expect(CycleSchema.safeParse({ ...example("Cycle"), id: "abc" }).success).toBe(false);
    expect(SleepSchema.safeParse({ ...example("Sleep"), score_state: "DONE" }).success).toBe(false);
    expect(WorkoutSchema.safeParse({ ...example("WorkoutV2"), timezone_offset: "EST" }).success).toBe(false);
    expect(pageSchema("recovery").safeParse({ records: [{ cycle_id: 1 }] }).success).toBe(false);
  });

  it("keep only first_name from the profile", () => {
    expect(ProfileSchema.parse(example("UserBasicProfile"))).toEqual({ first_name: "John" });
  });

  it("parse a page with and without next_token", () => {
    expect(pageSchema("cycle").parse({ records: [example("Cycle")], next_token: "abc" }).next_token).toBe("abc");
    expect(pageSchema("cycle").parse({ records: [] }).next_token).toBeUndefined();
  });
});
