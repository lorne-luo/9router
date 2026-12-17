import { describe, it, expect } from "vitest";
import { maskConnectionApiKey, REVEALABLE_AUTH_TYPES } from "@/lib/providerConnectionResponse";

describe("maskConnectionApiKey", () => {
  const longKey = "sk-abcdefghijklmnopqrstuvwxyz";

  it("shows first/last 4 chars of a plain API key", () => {
    expect(maskConnectionApiKey({ authType: "apikey", apiKey: longKey })).toBe(`sk-a${"*".repeat(20)}wxyz`);
  });

  it("fully masks short API keys", () => {
    expect(maskConnectionApiKey({ authType: "apikey", apiKey: "short" })).toBe("****");
  });

  it("never exposes characters of a non-API-key credential (web-session cookie)", () => {
    expect(maskConnectionApiKey({ authType: "cookie", apiKey: longKey })).toBe("****");
  });

  it("returns null when there is no key", () => {
    expect(maskConnectionApiKey({ authType: "apikey", apiKey: "" })).toBeNull();
  });

  it("revealable types are exactly the plain API key types", () => {
    expect([...REVEALABLE_AUTH_TYPES].sort()).toEqual(["api_key", "apikey"]);
  });
});
