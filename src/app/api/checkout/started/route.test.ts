import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";

const id = "3e8b8b45-7cf6-4d0e-aed0-572b26d51d01";
const site = "https://roccandy.com.au";
const send = vi.fn();
const request = (eventId = id, origin = site) => new Request(site + "/api/checkout/started", {
  method: "POST",
  headers: { origin, "x-checkout-event-id": eventId },
});

beforeEach(() => {
  vi.stubGlobal("fetch", send);
  vi.stubEnv("OPENAI_ADS_CONVERSIONS_API_KEY", "test-key");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", site);
  vi.stubEnv("ALLOW_PREVIEW_CRAWL", "false");
  send.mockResolvedValue(new Response(null, {status: 200}));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each(["production", "preview"])("sends only checkout_started with the shared ID in %s", async (stage) => {
  vi.stubEnv("VERCEL_ENV", stage);
  expect((await POST(request())).status).toBe(204);
  expect(send).toHaveBeenCalledOnce();
  const [url, init] = send.mock.calls[0];
  expect(url).toBe("https://bzr.openai.com/v1/events?pid=6FiJjVq8nSCUgSeNbXzGkA");
  expect(init.headers.Authorization).toBe("Bearer test-key");
  expect(JSON.parse(init.body)).toEqual({
    validate_only: stage !== "production",
    events: [{
      id, type: "checkout_started", timestamp_ms: expect.any(Number),
      action_source: "web", source_url: site + "/checkout", data: { type: "contents" },
    }],
  });
});

it("does not forward invalid, cross-origin or unconfigured requests", async () => {
  expect((await POST(request("wrong"))).status).toBe(400);
  expect((await POST(request(id, "https://example.com"))).status).toBe(403);
  vi.stubEnv("OPENAI_ADS_CONVERSIONS_API_KEY", "");
  expect((await POST(request())).status).toBe(204);
  expect(send).not.toHaveBeenCalled();
});

it("never exposes provider errors to shoppers", async () => {
  const log = vi.spyOn(console, "warn").mockImplementation(() => {});
  send.mockResolvedValueOnce(new Response("private", {status: 401}));
  send.mockRejectedValueOnce(new Error("timeout"));
  for (let i = 0; i < 2; i++) {
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(await response.text()).toBe("");
  }
  expect(log).toHaveBeenCalledTimes(2);
});
