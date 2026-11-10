import { describe, expect, it, vi } from "vitest";
import "../translator/registerAll.js";

const { executeMock, appendRequestLogMock } = vi.hoisted(() => ({
  executeMock: vi.fn(),
  appendRequestLogMock: vi.fn(async () => {}),
}));

vi.mock("../../open-sse/executors/index.js", () => ({
  getExecutor: () => ({ noAuth: true, execute: executeMock }),
}));
vi.mock("@/lib/usageDb.js", () => ({
  trackPendingRequest: vi.fn(),
  appendRequestLog: appendRequestLogMock,
  saveRequestDetail: vi.fn(async () => {}),
}));

const { handleChatCore } = await import("../../open-sse/handlers/chatCore.js");

describe("Antigravity inline data rejection in Recent Requests", () => {
  it("logs the rejected request as FAILED 400 with its combo name", async () => {
    const result = await handleChatCore({
      body: {
        userAgent: "antigravity",
        request: { contents: [{ role: "user", parts: [{ text: "Read:" }, { inlineData: { mimeType: "application/octet-stream", data: "AAEC" } }] }] },
      },
      modelInfo: { provider: "codex", model: "gpt-6.1-sol" },
      credentials: { accessToken: "test-token", providerSpecificData: {} },
      connectionId: "test-connection",
      clientRawRequest: { comboName: "my-combo" },
    });

    expect(result.status).toBe(400);
    expect(executeMock).not.toHaveBeenCalled();
    expect(appendRequestLogMock).toHaveBeenCalledWith(expect.objectContaining({
      provider: "codex",
      connectionId: "test-connection",
      comboName: "my-combo",
      status: "FAILED 400",
    }));
  });
});
