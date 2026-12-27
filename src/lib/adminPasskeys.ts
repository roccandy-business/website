import {
  generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import type { AdminUserRecord } from "./adminUsers";
import { supabaseAdminClient as db } from "./supabase/admin";

import { adminPasskeyOrigin } from "./passkeyMode";
const now = () => new Date().toISOString();
type Purpose = "login" | "register";

export async function beginPasskey(user: AdminUserRecord, purpose: Purpose, invite?: string) {
  if (!user.auth_version || !user.is_active) throw new Error("Inactive account");
  if (purpose === "register") {
    if (!invite) throw new Error("Invitation required");
    const used = await db.rpc("consume_admin_passkey_invite", {
      p_user_id: user.id, p_version: user.auth_version, p_code: invite,
    });
    if (used.error || !used.data) throw new Error("Invitation unavailable");
  }
  const keys = await db.from("admin_passkeys").select("credential_id").eq("user_id", user.id);
  if (keys.error) throw new Error("Cannot load credentials");
  const credentials = keys.data.map(({ credential_id }) => ({ id: credential_id }));
  if (purpose === "login" && !credentials.length) throw new Error("No credentials");
  const rpID = new URL(adminPasskeyOrigin()).hostname;
  const options = purpose === "login"
    ? await generateAuthenticationOptions({ rpID, allowCredentials: credentials, userVerification: "required" })
    : await generateRegistrationOptions({
        rpID, rpName: "Roc Candy Admin", userID: new TextEncoder().encode(user.id),
        userName: user.email, excludeCredentials: credentials,
        authenticatorSelection: { userVerification: "required", residentKey: "required" },
        attestationType: "none",
      });
  const saved = await db.from("admin_passkey_challenges").upsert({
    user_id: user.id, purpose, challenge: options.challenge, auth_version: user.auth_version,
    expires_at: new Date(Date.now() + 180_000).toISOString(),
  }, { onConflict: "user_id,purpose" });
  if (saved.error) throw new Error("Challenge unavailable");
  return options;
}

async function consume(user: AdminUserRecord, purpose: Purpose) {
  if (!user.auth_version || !user.is_active) throw new Error("Inactive account");
  const { data, error } = await db.from("admin_passkey_challenges").delete()
    .eq("user_id", user.id).eq("auth_version", user.auth_version).eq("purpose", purpose)
    .gt("expires_at", now()).select("challenge").single();
  if (error || !data?.challenge) throw new Error("Challenge expired");
  return data.challenge as string;
}

export async function finishRegistration(user: AdminUserRecord, response: RegistrationResponseJSON) {
  const adminOrigin = adminPasskeyOrigin();
  const rpID = new URL(adminOrigin).hostname;
  const result = await verifyRegistrationResponse({
    response, expectedOrigin: adminOrigin, expectedRPID: rpID,
    expectedChallenge: await consume(user, "register"), requireUserVerification: true,
  });
  if (!result.verified || !result.registrationInfo) throw new Error("Registration failed");
  const key = result.registrationInfo.credential;
  const { error } = await db.from("admin_passkeys").insert({
    user_id: user.id, credential_id: key.id, counter: key.counter,
    public_key: Buffer.from(key.publicKey).toString("base64url"),
  });
  if (error) throw new Error("Could not save passkey");
}

export async function verifyLogin(user: AdminUserRecord, assertion: string) {
  try {
    const response = JSON.parse(assertion) as AuthenticationResponseJSON;
    const expectedChallenge = await consume(user, "login");
    const { data, error } = await db.from("admin_passkeys").select("credential_id,public_key,counter")
      .eq("user_id", user.id).eq("credential_id", response.id).single();
    if (error || !data) return null;
    const adminOrigin = adminPasskeyOrigin();
    const rpID = new URL(adminOrigin).hostname;
    const result = await verifyAuthenticationResponse({
      response, expectedOrigin: adminOrigin, expectedRPID: rpID, expectedChallenge,
      requireUserVerification: true,
      credential: { id: data.credential_id, counter: data.counter,
        publicKey: new Uint8Array(Buffer.from(data.public_key, "base64url")) },
    });
    if (!result.verified) return null;
    const updated = await db.from("admin_passkeys").update({
      counter: result.authenticationInfo.newCounter, last_used_at: now(),
    }).eq("user_id", user.id).eq("credential_id", response.id).eq("counter", data.counter)
      .select("credential_id").single();
    return updated.error ? null : updated.data?.credential_id ?? null;
  } catch {
    return null;
  }
}

export async function currentAdmin(id: string, version: string, credentialId?: string) {
  const { data, error } = await db.from("admin_users").select("id,email,role,display_name")
    .eq("id", id).eq("is_active", true).eq("auth_version", version).single();
  if (error || !data) return null;
  if (credentialId) {
    const key = await db.from("admin_passkeys").select("credential_id").eq("user_id", id)
      .eq("credential_id", credentialId).single();
    if (key.error || !key.data) return null;
  }
  return data;
}
