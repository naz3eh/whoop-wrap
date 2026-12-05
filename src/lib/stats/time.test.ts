import { describe, expect, it } from "vitest";
import { addDays, localDate, localMinuteOfDay, offsetLabel, offsetMinutes, weekdayIndex, wrapWindow } from "./time";

describe("offsets", () => {
  it("parses WHOOP offsets", () => {
    expect(offsetMinutes("Z")).toBe(0);
    expect(offsetMinutes("-05:00")).toBe(-300);
    expect(offsetMinutes("+05:30")).toBe(330);
    expect(offsetLabel("+05:30")).toBe("UTC+05:30");
    expect(offsetLabel("-05:00")).toBe("UTC-05:00");
    expect(offsetLabel("Z")).toBe("UTC");
    expect(offsetLabel("+00:00")).toBe("UTC");
  });

  it("finds the local date across midnight", () => {
    const ms = Date.parse("2026-03-01T03:00:00.000Z");
    expect(localDate(ms, "Z")).toBe("2026-03-01");
    expect(localDate(ms, "-05:00")).toBe("2026-02-28");
    expect(localDate(Date.parse("2026-03-01T20:00:00.000Z"), "+05:30")).toBe("2026-03-02");
    expect(localMinuteOfDay(Date.parse("2026-03-01T18:00:00.000Z"), "+05:30")).toBe(23 * 60 + 30);
  });
});

describe("calendar", () => {
  it("adds days and finds weekdays (Monday is 0)", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(weekdayIndex("2026-12-07")).toBe(0);
    expect(weekdayIndex("2026-12-06")).toBe(6);
  });
});

describe("wrapWindow", () => {
  it("uses the current year outside January", () => {
    expect(wrapWindow("2026-12-05T18:00:00.000Z")).toEqual({
      year: 2026,
      start: "2026-01-01",
      end: "2026-12-05",
      fetchStart: "2025-12-31T00:00:00.000Z",
    });
  });
  it("uses the previous full year in January", () => {
    expect(wrapWindow("2027-01-15T08:00:00.000Z")).toEqual({
      year: 2026,
      start: "2026-01-01",
      end: "2026-12-31",
      fetchStart: "2025-12-31T00:00:00.000Z",
    });
  });
});
