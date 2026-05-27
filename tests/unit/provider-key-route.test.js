import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getProviderConnectionById: vi.fn(),
  verifyDashboardPassword: vi.fn(),
}));

vi.mock("@/models", () => ({ getProviderConnectionById: mocks.getProviderConnectionById }));
vi.mock("@/lib/auth/dashboardSession", () => ({ verifyDashboardPassword: mocks.verifyDashboardPassword }));

const { GET } = await import("../../src/app/api/providers/[id]/key/route.js");

function call(headers = {}) {
  const request = new Request("http://localhost/api/providers/conn-1/key", { headers });
  return GET(request, { params: Promise.resolve({ id: "conn-1" }) });
}

describe("GET /api/providers/[id]/key", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.verifyDashboardPassword.mockImplementation(async (pw) => pw === "right");
    mocks.getProviderConnectionById.mockResolvedValue({ id: "conn-1", authType: "apikey", apiKey: "sk-secret-123456" });
  });

  it("returns 401 without the dashboard password and never loads the connection", async () => {
    const res = await call();
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(mocks.getProviderConnectionById).not.toHaveBeenCalled();
  });

  it("returns 401 for a wrong password", async () => {
    const res = await call({ "x-9r-password": "wrong" });
    expect(res.status).toBe(401);
    expect(mocks.getProviderConnectionById).not.toHaveBeenCalled();
  });

  it("ignores the CLI token header as a password bypass", async () => {
    const res = await call({ "x-9r-cli-token": "anything" });
    expect(res.status).toBe(401);
  });

  it.each(["apikey", "api_key"])("returns the %s key with the right password, uncached", async (authType) => {
    mocks.getProviderConnectionById.mockResolvedValue({ id: "conn-1", authType, apiKey: "sk-secret-123456" });
    const res = await call({ "x-9r-password": "right" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ apiKey: "sk-secret-123456" });
  });

  it.each(["cookie", "oauth", "access_token", "mcode-lease", "none"])("refuses to reveal %s credentials", async (authType) => {
    mocks.getProviderConnectionById.mockResolvedValue({ id: "conn-1", authType, apiKey: "__Secure-1PSID=abc" });
    const res = await call({ "x-9r-password": "right" });
    expect(res.status).toBe(400);
    expect(JSON.stringify(await res.json())).not.toContain("__Secure-1PSID");
  });

  it("returns 404 for an unknown connection", async () => {
    mocks.getProviderConnectionById.mockResolvedValue(null);
    const res = await call({ "x-9r-password": "right" });
    expect(res.status).toBe(404);
  });
});
