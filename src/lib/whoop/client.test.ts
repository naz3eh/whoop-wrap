import { describe, expect, it } from "vitest";
import { authorizeUrl, pageUrl, SCOPES } from "./client";

const cfg = { clientId: "cid", clientSecret: "secret", redirectUri: "http://localhost:3000/api/auth/callback", sessionSecret: "x".repeat(32) };

describe("whoop client urls", () => {
  it("asks for exactly the six read scopes and never offline", () => {
    const u = new URL(authorizeUrl(cfg, "Ab3dEf9h"));
    expect(u.origin + u.pathname).toBe("https://api.prod.whoop.com/oauth/oauth2/auth");
    expect(u.searchParams.get("scope")).toBe("read:recovery read:cycles read:sleep read:workout read:profile read:body_measurement");
    expect(u.searchParams.get("scope")).not.toContain("offline");
    expect(u.searchParams.get("response_type")).toBe("code");
    expect(u.searchParams.get("state")).toBe("Ab3dEf9h");
    expect(u.searchParams.get("redirect_uri")).toBe(cfg.redirectUri);
    expect(u.searchParams.has("client_secret")).toBe(false);
    expect(SCOPES).toHaveLength(6);
  });

  it("sets limit 25 and the window start on every page, on v2 paths only", () => {
    const u = new URL(pageUrl("sleep", "tok/+=", "2026-12-05T18:00:00.000Z", "https://api.prod.whoop.com/developer"));
    expect(u.pathname).toBe("/developer/v2/activity/sleep");
    expect(u.searchParams.get("limit")).toBe("25");
    expect(u.searchParams.get("start")).toBe("2025-12-31T00:00:00.000Z");
    expect(u.searchParams.get("nextToken")).toBe("tok/+=");
    expect(u.searchParams.has("end")).toBe(false);
    expect(new URL(pageUrl("cycle", undefined, "2027-01-10T00:00:00.000Z", "https://h/developer")).searchParams.get("start")).toBe("2025-12-31T00:00:00.000Z");
    for (const r of ["cycle", "recovery", "sleep", "workout"] as const) expect(pageUrl(r, undefined, "2026-06-01T00:00:00.000Z", "https://h/developer")).not.toContain("/v1/");
  });
});
