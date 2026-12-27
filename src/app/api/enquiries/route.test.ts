import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sendWebsiteEnquiryEmails } = vi.hoisted(() => ({
  sendWebsiteEnquiryEmails: vi.fn(),
}));

vi.mock("@/lib/email", () => ({
  sendWebsiteEnquiryEmails,
}));

import { POST } from "@/app/api/enquiries/route";

function makeRequest(body: Record<string, unknown>, ip = "203.0.113.10") {
  return new Request("https://roccandy.com.au/api/enquiries", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://roccandy.com.au",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

function makeMultipartRequest(
  fields: Record<string, string>,
  files: File[],
  ip = "203.0.113.20",
) {
  const formData = new FormData();
  Object.entries(fields).forEach(([key, value]) => formData.set(key, value));
  files.forEach((file) => formData.append("attachments", file));
  return new Request("https://roccandy.com.au/api/enquiries", {
    method: "POST",
    headers: {
      Origin: "https://roccandy.com.au",
      "x-forwarded-for": ip,
    },
    body: formData,
  });
}

describe("POST /api/enquiries", () => {
  beforeEach(() => {
    sendWebsiteEnquiryEmails.mockReset();
    sendWebsiteEnquiryEmails.mockResolvedValue({ reference: "RCQ-TEST1234" });
  });

  it("sends a valid enquiry to the email handler", async () => {
    const response = await POST(
      makeRequest({
        name: "Jane Smith",
        email: "jane@example.com",
        phone: "0412 345 678",
        interest: "wedding",
        message: "Please help us choose candy for our wedding.",
        sourcePage: "/contact?interest=wedding",
        startedAt: Date.now() - 30_000,
        website: "",
      }),
    );
    const payload = (await response.json()) as { ok: boolean; reference: string };

    expect(response.status).toBe(200);
    expect(payload.ok).toBe(true);
    expect(payload.reference).toMatch(/^RCQ-[A-Z0-9]{8}$/);
    expect(sendWebsiteEnquiryEmails).toHaveBeenCalledWith(
      expect.objectContaining({
        reference: payload.reference,
        enquiry: expect.objectContaining({
          name: "Jane Smith",
          email: "jane@example.com",
          interest: "wedding",
          sourcePage: "/contact?interest=wedding",
        }),
      }),
    );
  });

  it("rejects invalid enquiries before sending email", async () => {
    const response = await POST(
      makeRequest(
        {
          name: "J",
          email: "invalid",
          message: "Short",
        },
        "203.0.113.11",
      ),
    );

    expect(response.status).toBe(400);
    expect(sendWebsiteEnquiryEmails).not.toHaveBeenCalled();
  });

  it("returns a useful retry message if inbox delivery fails", async () => {
    sendWebsiteEnquiryEmails.mockRejectedValueOnce(new Error("SMTP unavailable"));
    const response = await POST(
      makeRequest(
        {
          name: "Jane Smith",
          email: "jane@example.com",
          interest: "general",
          message: "Please send some information about your custom candy.",
        },
        "203.0.113.12",
      ),
    );
    const payload = (await response.json()) as { error: string };

    expect(response.status).toBe(503);
    expect(payload.error).toContain("enquiries@roccandy.com.au");
  });

  it("rejects cross-site submissions", async () => {
    const request = new Request("https://roccandy.com.au/api/enquiries", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://example.com",
      },
      body: JSON.stringify({}),
    });

    const response = await POST(request);

    expect(response.status).toBe(403);
    expect(sendWebsiteEnquiryEmails).not.toHaveBeenCalled();
  });

  it("validates and sends uploaded attachments to the email handler", async () => {
    const response = await POST(
      makeMultipartRequest(
        {
          name: "Jane Smith",
          email: "jane@example.com",
          interest: "branded",
          message: "Please use our attached logo for the candy.",
        },
        [
          new File(
            [Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.from("logo")])],
            "our-logo.png",
            { type: "image/png" },
          ),
        ],
      ),
    );

    expect(response.status).toBe(200);
    expect(sendWebsiteEnquiryEmails).toHaveBeenCalledWith(
      expect.objectContaining({
        attachments: [
          expect.objectContaining({
            filename: "our-logo.png",
            contentType: "image/png",
          }),
        ],
      }),
    );
  });

  it("rejects a renamed file whose contents do not match its extension", async () => {
    const response = await POST(
      makeMultipartRequest(
        {
          name: "Jane Smith",
          email: "jane@example.com",
          message: "Please review the attached design file.",
        },
        [new File(["not really a PDF"], "design.pdf", { type: "application/pdf" })],
        "203.0.113.21",
      ),
    );
    const payload = (await response.json()) as { error: string };

    expect(response.status).toBe(400);
    expect(payload.error).toContain("does not appear to be a valid PDF");
    expect(sendWebsiteEnquiryEmails).not.toHaveBeenCalled();
  });
});

describe("enquiry verification", () => {
  const fields = { name: "Fixture", email: "person@example.test", message: "Please quote on candy." };
  const token = { "cf-turnstile-response": "fixture-token" };
  const valid = { success: true, action: "enquiry", hostname: "roccandy.com.au" };
  const verify = vi.fn();

  beforeEach(() => {
    sendWebsiteEnquiryEmails.mockResolvedValue({});
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "fixture-key");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "fixture-secret");
    vi.stubGlobal("fetch", verify);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("blocks mail when production has no keys", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    expect((await POST(makeRequest(fields, "192.0.2.1"))).status).toBe(503);
    expect(sendWebsiteEnquiryEmails).not.toHaveBeenCalled();
  });

  it("requires a token even for JSON", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    expect((await POST(makeRequest(fields, "192.0.2.2"))).status).toBe(403);
    expect(verify).not.toHaveBeenCalled();
    expect(info.mock.calls).toEqual([[JSON.stringify({ event: "website_enquiry", outcome: "invalid" })]]);
    expect(sendWebsiteEnquiryEmails).not.toHaveBeenCalled();
  });

  it.each([
    { ...valid, success: false },
    { ...valid, action: "other" },
    { ...valid, hostname: "example.test" },
  ])("rejects an invalid verification result %o", async (result) => {
    verify.mockResolvedValueOnce(Response.json(result));
    expect((await POST(makeRequest({ ...fields, ...token }, "192.0.2.3"))).status).toBe(403);
    expect(sendWebsiteEnquiryEmails).not.toHaveBeenCalled();
  });

  it("preserves mail safety during provider outages", async () => {
    verify.mockRejectedValueOnce(new Error("timeout"));
    expect((await POST(makeRequest({ ...fields, ...token }, "192.0.2.4"))).status).toBe(503);
    expect(sendWebsiteEnquiryEmails).not.toHaveBeenCalled();
  });

  it("accepts verified artwork and shares only the token and secret with Siteverify", async () => {
    verify.mockResolvedValueOnce(Response.json(valid));
    const request = makeMultipartRequest({ ...fields, ...token }, [
      new File(["%PDF-fixture"], "logo.pdf", { type: "application/pdf" }),
    ], "192.0.2.5");
    expect((await POST(request)).status).toBe(200);
    expect(Object.fromEntries(verify.mock.calls[0][1].body)).toEqual({
      secret: "fixture-secret", response: "fixture-token",
    });
    expect(sendWebsiteEnquiryEmails).toHaveBeenCalledTimes(1);
  });
});

describe("enquiry limits", () => {
  const fields = { name: "Fixture", email: "person@example.test", message: "Please quote on candy." };

  it("limits the actual JSON body without relying on a length header", async () => {
    const request = makeRequest({ ...fields, message: "x".repeat(4_250_001) }, "192.0.2.11");
    expect(request.headers.has("content-length")).toBe(false);
    expect((await POST(request)).status).toBe(413);
    expect(sendWebsiteEnquiryEmails).not.toHaveBeenCalled();
  });

  it("limits actual multipart bytes before attachment processing", async () => {
    const request = makeMultipartRequest(fields, [
      new File([new Uint8Array(4_250_001)], "large.png"),
    ], "192.0.2.12");
    expect((await POST(request)).status).toBe(413);
    expect(sendWebsiteEnquiryEmails).not.toHaveBeenCalled();
  });

  it.each([
    [4, 20],
    [2, 2_000_001],
  ])("rejects %i files of %i bytes", async (count, size) => {
    const files = Array.from({ length: count }, () => new File(["%PDF-", new Uint8Array(size - 5)], "logo.pdf"));
    expect((await POST(makeMultipartRequest(fields, files, "192.0.2.13"))).status).toBe(400);
    expect(sendWebsiteEnquiryEmails).not.toHaveBeenCalled();
  });

  it("keeps the rate limit and retry header without logging request details", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    for (let i = 0; i < 5; i++) {
      expect((await POST(makeRequest({ ...fields, website: "fixture" }, "192.0.2.14"))).status).toBe(200);
    }
    const res = await POST(makeRequest(fields, "192.0.2.14"));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(info).toHaveBeenLastCalledWith(JSON.stringify({ event: "website_enquiry", outcome: "rate_limited" }));
    expect(sendWebsiteEnquiryEmails).not.toHaveBeenCalled();
  });
});
