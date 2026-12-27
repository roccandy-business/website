import { randomUUID } from "node:crypto";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { beginPasskey, finishRegistration, verifyLogin } from "@/lib/adminPasskeys";
import { verifyAdminUserPassword } from "@/lib/adminUsers";
import { adminPasskeyOrigin, passkeyMode } from "@/lib/passkeyMode";
import { getClientIp, rateLimit } from "@/lib/rateLimit";
import { supabaseAdminClient } from "@/lib/supabase/admin";

const headers = { "Cache-Control": "private, no-store" };
const denied = () => NextResponse.json({ error: "Could not complete passkey setup." }, { status: 403, headers });

export async function POST(request: Request) {
  if (passkeyMode() === "off" || request.headers.get("origin") !== adminPasskeyOrigin() ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json") return denied();
  const limit = rateLimit(`self-passkey:${getClientIp(request)}`, { max: 20, windowMs: 300_000 });
  if (!limit.ok) return NextResponse.json({ error: "Please try again later." }, { status: 429, headers });

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || !session.user.email || session.user.isBootstrap) return denied();
    const { action, password, response, credentialId } = await request.json();
    if (typeof password !== "string" || !password) return denied();
    const user = await verifyAdminUserPassword(session.user.email, password);
    if (!user || user.id !== session.user.id || !user.auth_version) return denied();

    if (action === "register") {
      const code = randomUUID();
      const { error } = await supabaseAdminClient.from("admin_passkey_invites").upsert({
        user_id: user.id, auth_version: user.auth_version, code,
        expires_at: new Date(Date.now() + 180_000).toISOString(),
      }, { onConflict: "user_id" });
      if (error) return denied();
      return NextResponse.json(await beginPasskey(user, "register", code), { headers });
    }
    if (action === "finish") {
      await finishRegistration(user, response);
      return NextResponse.json({ ok: true }, { headers });
    }
    if (action === "test-options") {
      if (typeof credentialId !== "string" || !credentialId) return denied();
      const options = await beginPasskey(user, "login");
      if (!("allowCredentials" in options)) return denied();
      const allowed = options.allowCredentials?.filter(key => key.id === credentialId);
      if (!allowed?.length) return denied();
      return NextResponse.json({ ...options, allowCredentials: allowed }, { headers });
    }
    if (action === "test") {
      if (typeof credentialId !== "string" || typeof response !== "object" ||
          !response || response.id !== credentialId) return denied();
      const verified = await verifyLogin(user, JSON.stringify(response));
      if (verified !== credentialId) return denied();
      return NextResponse.json({ ok: true }, { headers });
    }
    return denied();
  } catch {
    return denied();
  }
}
