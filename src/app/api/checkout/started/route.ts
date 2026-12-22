import { ADS_PIXEL_ID } from "@/lib/adsPixel";
import { getClientIp, rateLimit } from "@/lib/rateLimit";
import { getSiteBaseUrl } from "@/lib/siteUrl";

const eventIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const key = process.env.OPENAI_ADS_CONVERSIONS_API_KEY?.trim();
  if (!key) return new Response(null, { status: 204 });
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return new Response(null, { status: 403 });
  }
  const id = request.headers.get("x-checkout-event-id");
  if (!id || !eventIdPattern.test(id)) return new Response(null, { status: 400 });
  const limit = rateLimit(`checkout-started:${getClientIp(request)}`, { windowMs: 60_000, max: 20 });
  if (!limit.ok) return new Response(null, { status: 429 });

  // Only the shared ID comes from the browser. Never forward the cart, URL parameters or customer data.
  try {
    const response = await fetch(`https://bzr.openai.com/v1/events?pid=${ADS_PIXEL_ID}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        validate_only: process.env.VERCEL_ENV !== "production",
        events: [{
          id,
          type: "checkout_started",
          timestamp_ms: Date.now(),
          source_url: new URL("/checkout", getSiteBaseUrl()).href,
          action_source: "web",
          data: { type: "contents" },
        }],
      }),
      signal: AbortSignal.timeout(3000),
      redirect: "error",
    });
    if (response.ok) return new Response(null, { status: 204 });
    console.warn("OpenAI Ads checkout event rejected", response.status);
  } catch {
    console.warn("OpenAI Ads checkout event unavailable");
  }
  return new Response(null, { status: 502 });
}
