// A stream stopped by the DSML guard is a failed request: it must reach Recent
// Requests as FAILED 502 and be saved as an error detail, not recorded as success.
import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  saveRequestUsage: vi.fn(async () => {}),
  appendRequestLog: vi.fn(async () => {}),
  saveRequestDetail: vi.fn(async () => {}),
}));
vi.mock("@/lib/usageDb.js", () => mocks);

const { createPassthroughStreamWithLogger } = await import("../../open-sse/utils/stream.js");
const { buildOnStreamComplete } = await import("../../open-sse/handlers/chatCore/streamingHandler.js");
const { DSML_LEAK_MESSAGE } = await import("../../open-sse/utils/dsmlGuard.js");

const enc = new TextEncoder();
const sse = (content) => `data: ${JSON.stringify({ id: "x", choices: [{ delta: { content }, finish_reason: null }] })}\n\n`;
const upstream = (parts) => new ReadableStream({
  start(c) { for (const p of parts) c.enqueue(enc.encode(p)); c.close(); },
});
const body = { stream: true, tools: [{ type: "function", function: { name: "web_search" } }] };
const model = "nebius/deepseek-ai/DeepSeek-V4-Flash";

function run(parts) {
  const { onStreamComplete } = buildOnStreamComplete({
    provider: "nebius", model, connectionId: "conn-1", apiKey: null, requestStartTime: Date.now(),
    body, stream: true, clientRawRequest: { endpoint: "/v1/chat/completions", comboName: "Main" },
  });
  const out = upstream(parts).pipeThrough(
    createPassthroughStreamWithLogger("nebius", null, model, "conn-1", body, onStreamComplete),
  );
  return new Response(out).text();
}

beforeEach(() => {
  mocks.saveRequestUsage.mockClear();
  mocks.appendRequestLog.mockClear();
  mocks.saveRequestDetail.mockClear();
});

describe("DSML leak bookkeeping", () => {
  it("records a guarded leak as FAILED 502, not as a successful usage row", async () => {
    await run([sse("hello"), sse("</invoke>")]);

    expect(mocks.saveRequestUsage).not.toHaveBeenCalled();
    expect(mocks.appendRequestLog).toHaveBeenCalledWith(expect.objectContaining({
      status: "FAILED 502", provider: "nebius", connectionId: "conn-1", comboName: "Main",
    }));
    const detail = mocks.saveRequestDetail.mock.calls.at(-1)[0];
    expect(detail.status).toBe("error");
    expect(detail.comboName).toBe("Main");
    expect(detail.response).toMatchObject({ status: 502, error: DSML_LEAK_MESSAGE });
  });

  it("still records a healthy guarded stream as success", async () => {
    await run([sse("hello"), "data: [DONE]\n\n"]);

    expect(mocks.saveRequestUsage).toHaveBeenCalledTimes(1);
    expect(mocks.appendRequestLog).not.toHaveBeenCalledWith(expect.objectContaining({ status: "FAILED 502" }));
    expect(mocks.saveRequestDetail.mock.calls.at(-1)[0].status).toBe("success");
  });
});
