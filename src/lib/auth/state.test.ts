import { describe, expect, it } from "vitest";
import { createState, isValidState, statesMatch, STATE_LENGTH } from "./state";

describe("oauth state", () => {
  it("is eight alphanumeric characters", () => {
    for (let i = 0; i < 200; i++) {
      const s = createState();
      expect(s).toHaveLength(STATE_LENGTH);
      expect(s).toMatch(/^[A-Za-z0-9]{8}$/);
    }
  });
  it("drops bytes at or above 248 so no character is favoured", () => {
    const bytes = [255, 248, 0, 61, 62, 247, 1, 2, 3, 4, 5];
    const s = createState(() => Uint8Array.from(bytes));
    // 0 -> A, 61 -> 9, 62 -> A (62 mod 62), 247 -> 247 mod 62 = 61 -> 9, then 1..4
    expect(s).toBe("A9A9BCDE");
  });
  it("compares only well-formed equal states", () => {
    expect(statesMatch("Ab3dEf9h", "Ab3dEf9h")).toBe(true);
    expect(statesMatch("Ab3dEf9h", "Ab3dEf9i")).toBe(false);
    expect(statesMatch("Ab3dEf9h", undefined)).toBe(false);
    expect(statesMatch("short", "short")).toBe(false);
    expect(isValidState("Ab3dEf9!")).toBe(false);
  });
});
