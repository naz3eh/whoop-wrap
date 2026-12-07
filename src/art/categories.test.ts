import { describe, expect, it } from "vitest";
import { categoryArt, categoryOf, isCounted, sportKey, sportName, sportNameLower } from "./categories";

describe("sport keys", () => {
  it.each([
    ["Strength Trainer", "strength-trainer", "Strength Trainer"],
    ["strength_trainer", "strength-trainer", "Strength Trainer"],
    ["Hiking/Rucking", "hiking-rucking", "Hiking/Rucking"],
    ["Track & Field", "track-field", "Track & Field"],
    ["HIIT", "hiit", "HIIT"],
    ["F45 Training", "f45-training", "F45 Training"],
    ["mountain_biking", "mountain-biking", "Mountain Biking"],
    ["  running ", "running", "Running"],
  ])("%s becomes %s", (raw, key, name) => {
    expect(sportKey(raw)).toBe(key);
    expect(sportName(sportKey(raw))).toBe(name);
  });
});

describe("categories", () => {
  it("puts exactly the four lifting keys in lift", () => {
    for (const k of ["weightlifting", "powerlifting", "strength-trainer", "functional-fitness"]) expect(categoryOf(k)).toBe("lift");
    expect(categoryOf("hiit")).toBe("conditioning");
  });
  it("maps sports to their groups", () => {
    expect(categoryOf("running")).toBe("run");
    expect(categoryOf("hiking-rucking")).toBe("run");
    expect(categoryOf("spin")).toBe("ride");
    expect(categoryOf("rowing")).toBe("water");
    expect(categoryOf("hot-yoga")).toBe("mind");
    expect(categoryOf("jiu-jitsu")).toBe("combat");
    expect(categoryOf("soccer")).toBe("ball");
  });
  it("gives racket sports their own art, apart from team ball sports", () => {
    for (const k of ["tennis", "padel", "squash", "badminton", "pickleball"]) expect(categoryOf(k)).toBe("racket");
    for (const k of ["basketball", "rugby", "volleyball"]) expect(categoryOf(k)).toBe("ball");
    expect(categoryArt("racket")).toBe("racket");
  });
  it("keeps acronyms upper case in running text", () => {
    expect(sportNameLower("HIIT")).toBe("HIIT");
    expect(sportNameLower("F45 Training")).toBe("F45 training");
    expect(sportNameLower("Strength Trainer")).toBe("strength trainer");
  });
  it("gives other for an unknown key", () => {
    expect(categoryOf("skiing")).toBe("other");
    expect(categoryOf("a-sport-added-next-year")).toBe("other");
  });
  it("uses the swim art for water sports", () => {
    expect(categoryArt("water")).toBe("swim");
    expect(categoryArt("lift")).toBe("lift");
  });
});

describe("counting rule", () => {
  it("leaves non-exercise activities out", () => {
    for (const k of ["sauna", "meditation", "ice-bath", "commuting", "activity", "operations-flying"]) expect(isCounted(k)).toBe(false);
    for (const k of ["running", "weightlifting", "skiing"]) expect(isCounted(k)).toBe(true);
  });
});
