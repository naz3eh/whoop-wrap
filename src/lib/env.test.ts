import { describe, expect, it } from "vitest";
import { ConfigError, OFFICIAL_API_BASE, OFFICIAL_OAUTH_BASE, oauthConfig, resolveBases } from "./env";

describe("base override guard", () => {
  it("defaults to the official hosts", () => {
    expect(resolveBases({ NODE_ENV: "production" })).toEqual({ apiBase: OFFICIAL_API_BASE, oauthBase: OFFICIAL_OAUTH_BASE });
  });
  it("allows a local override outside production", () => {
    const b = resolveBases({ NODE_ENV: "development", WHOOP_API_BASE: "http://localhost:4100/developer/", WHOOP_OAUTH_BASE: "http://localhost:4100/oauth/oauth2" });
    expect(b.apiBase).toBe("http://localhost:4100/developer");
    expect(b.oauthBase).toBe("http://localhost:4100/oauth/oauth2");
  });
  it("throws in production for a non-official API base", () => {
    expect(() => resolveBases({ NODE_ENV: "production", WHOOP_API_BASE: "http://localhost:4100/developer" })).toThrow(ConfigError);
  });
  it("throws in production for a non-official OAuth base", () => {
    expect(() => resolveBases({ NODE_ENV: "production", WHOOP_OAUTH_BASE: "https://api.prod.whoop.com.evil.example/oauth/oauth2" })).toThrow(ConfigError);
    expect(() => resolveBases({ NODE_ENV: "production", WHOOP_OAUTH_BASE: "http://api.prod.whoop.com/oauth/oauth2" })).toThrow(ConfigError);
  });
  it("accepts the official host in production", () => {
    expect(resolveBases({ NODE_ENV: "production", WHOOP_API_BASE: OFFICIAL_API_BASE }).apiBase).toBe(OFFICIAL_API_BASE);
  });
});

describe("oauth config", () => {
  const full = { WHOOP_CLIENT_ID: "id", WHOOP_CLIENT_SECRET: "secret", WHOOP_REDIRECT_URI: "http://localhost:3000/api/auth/callback", SESSION_SECRET: "x".repeat(32) };
  it("returns null when anything is missing or the secret is short", () => {
    expect(oauthConfig({})).toBeNull();
    expect(oauthConfig({ ...full, SESSION_SECRET: "short" })).toBeNull();
    expect(oauthConfig({ ...full, WHOOP_CLIENT_SECRET: "" })).toBeNull();
  });
  it("returns the values when complete", () => {
    expect(oauthConfig(full)?.clientId).toBe("id");
  });
});
