const allowedHosts = new Set(["roccandy.com.au", "www.roccandy.com.au"]);

export async function verifyEnquiry(token: unknown): Promise<"ok" | "invalid" | "unavailable"> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  // Local fixtures and mail-disabled previews need no production credentials.
  if (!secret && !sitekey && process.env.VERCEL_ENV !== "production" &&
      (process.env.NODE_ENV !== "production" || process.env.SMTP_ENABLED === "false")) {
    return "ok";
  }
  if (!secret || !sitekey) return "unavailable";
  if (typeof token !== "string" || !token.trim() || token.length > 2048) return "invalid";

  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return "unavailable";
    const result = await response.json();
    if (result.success !== true || result.action !== "enquiry" || !allowedHosts.has(result.hostname)) {
      return "invalid";
    }
    return "ok";
  } catch {
    return "unavailable";
  }
}
