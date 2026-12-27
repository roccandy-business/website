import { NextResponse } from "next/server";
import { beginPasskey, finishRegistration } from "@/lib/adminPasskeys";
import { verifyAdminUserPassword } from "@/lib/adminUsers";
import { adminPasskeyOrigin, passkeyMode } from "@/lib/passkeyMode";
import { getClientIp, rateLimit } from "@/lib/rateLimit";

const headers = { "Cache-Control": "private, no-store" };
const denied = () => NextResponse.json({ error: "Passkey request unavailable." }, { status: 403, headers });

export async function POST(request: Request) {
  if (passkeyMode() === "off" || request.headers.get("origin") !== adminPasskeyOrigin() ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json") return denied();
  const limit = rateLimit(`admin-passkey:${getClientIp(request)}`, { max: 20, windowMs: 300_000 });
  if (!limit.ok) return NextResponse.json({ error: "Please try again later." }, { status: 429, headers });
  try {
    const { email, password, action, invite, response } = await request.json();
    if (typeof email !== "string" || typeof password !== "string" || !password) return denied();
    const user = await verifyAdminUserPassword(email.trim().toLowerCase(), password);
    if (!user) return denied();
    if (action === "finish") {
      await finishRegistration(user, response);
      return NextResponse.json({ ok: true }, { headers });
    }
    if (action !== "login" && action !== "register") return denied();
    const options = await beginPasskey(user, action, invite);
    return NextResponse.json(options, { headers });
  } catch {
    return denied();
  }
}
