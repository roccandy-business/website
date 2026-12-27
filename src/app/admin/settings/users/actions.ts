"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { getChangedFieldLabels, logAdminActivity } from "@/lib/adminActivity";
import {
  createAdminUser,
  countActiveAdminUsers,
  deleteAdminUser,
  getAdminUserById,
  getAdminUserByEmail,
  hasAnyAdminUsers,
  normalizeAdminEmail,
  updateAdminUserPassword,
  updateAdminUserProfile,
  verifyAdminUserPassword,
} from "@/lib/adminUsers";
import { removesActiveAdmin } from "@/lib/adminUserGuards";
import { requireAdminManageUsersAccess } from "@/lib/adminAuth";
import { passkeyMode } from "@/lib/passkeyMode";
import { rateLimit } from "@/lib/rateLimit";
import { supabaseAdminClient } from "@/lib/supabase/admin";
import type { AdminRole } from "@/types/next-auth";

const USERS_PATH = "/admin/settings/users";

function normalizeField(value: FormDataEntryValue | null) {
  return value?.toString().trim() ?? "";
}

function parseRole(value: string): AdminRole {
  if (value === "viewer" || value === "seo" || value === "editor" || value === "production" || value === "admin") {
    return value;
  }
  throw new Error("Invalid role.");
}

function parseBirthday(value: string) {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error("Birthday must be a valid date.");
  }
  return value;
}

export async function addAdminUser(formData: FormData) {
  await requireAdminManageUsersAccess();

  const email = normalizeAdminEmail(normalizeField(formData.get("email")));
  const displayName = normalizeField(formData.get("display_name")) || null;
  const birthday = parseBirthday(normalizeField(formData.get("birthday")));
  const password = normalizeField(formData.get("password"));
  const role = parseRole(normalizeField(formData.get("role")));

  if (!email) throw new Error("Email is required.");
  if (!password || password.length < 8) throw new Error("Password must be at least 8 characters.");

  await createAdminUser({ email, displayName, birthday, password, role });
  const createdUser = await getAdminUserByEmail(email);
  await logAdminActivity({
    area: "admin",
    action: "created",
    entityType: "admin-user",
    entityId: createdUser?.id ?? null,
    entityLabel: createdUser?.email ?? email,
    summary: `Created admin user "${createdUser?.email ?? email}".`,
    path: USERS_PATH,
    changedFields: ["Email", "Password", "Role"],
    metadata: {
      role,
      isActive: true,
    },
  });
  redirect(`${USERS_PATH}?updated=1`);
}

export async function updateAdminUserAction(formData: FormData) {
  const session = await requireAdminManageUsersAccess();
  const id = normalizeField(formData.get("id"));
  const displayName = normalizeField(formData.get("display_name")) || null;
  const birthday = parseBirthday(normalizeField(formData.get("birthday")));
  const role = parseRole(normalizeField(formData.get("role")));
  const isActive = formData.get("is_active") === "on";

  if (!id) throw new Error("User id is required.");
  if (session.user.id === id && !isActive) {
    throw new Error("You cannot deactivate your own account.");
  }

  const previousUser = await getAdminUserById(id);
  if (!previousUser) throw new Error("Admin user was not found.");
  if (
    removesActiveAdmin(previousUser, { role, is_active: isActive }) &&
    (await countActiveAdminUsers()) <= 1
  ) {
    throw new Error("Keep at least one active admin account. Create another admin before changing this account's role or status.");
  }
  await updateAdminUserProfile({ id, displayName, birthday, role, isActive });
  const nextUser = await getAdminUserById(id);
  if (previousUser && nextUser) {
    await logAdminActivity({
      area: "admin",
      action: "updated",
      entityType: "admin-user",
      entityId: nextUser.id,
      entityLabel: nextUser.email,
      summary: `Updated admin user "${nextUser.email}".`,
      path: USERS_PATH,
      changedFields: getChangedFieldLabels(
        {
          display_name: previousUser.display_name,
          birthday: previousUser.birthday,
          role: previousUser.role,
          is_active: previousUser.is_active,
        },
        {
          display_name: nextUser.display_name,
          birthday: nextUser.birthday,
          role: nextUser.role,
          is_active: nextUser.is_active,
        },
        {
          display_name: "Display name",
          birthday: "Birthday",
          role: "Role",
          is_active: "Account status",
        },
      ),
    });
  }
  redirect(`${USERS_PATH}?user=${encodeURIComponent(id)}&updated=1`);
}

export async function resetAdminUserPassword(formData: FormData) {
  await requireAdminManageUsersAccess();
  const id = normalizeField(formData.get("id"));
  const password = normalizeField(formData.get("password"));
  if (!id) throw new Error("User id is required.");
  if (!password || password.length < 8) throw new Error("Password must be at least 8 characters.");

  const user = await getAdminUserById(id);
  await updateAdminUserPassword(id, password);
  await logAdminActivity({
    area: "admin",
    action: "updated",
    entityType: "admin-user",
    entityId: user?.id ?? id,
    entityLabel: user?.email ?? "Admin user",
    summary: `Reset password for "${user?.email ?? "admin user"}".`,
    path: USERS_PATH,
    changedFields: ["Password"],
  });
  redirect(`${USERS_PATH}?user=${encodeURIComponent(id)}&updated=1`);
}

export async function deleteAdminUserAction(formData: FormData) {
  const session = await requireAdminManageUsersAccess();
  const id = normalizeField(formData.get("id"));
  if (!id) throw new Error("User id is required.");
  if (session.user.id === id) {
    throw new Error("You cannot delete your own account.");
  }

  const hasUsers = await hasAnyAdminUsers();
  if (!hasUsers) {
    throw new Error("No database-backed users exist yet.");
  }

  const deletedUser = await getAdminUserById(id);
  if (!deletedUser) throw new Error("Admin user was not found.");
  if (removesActiveAdmin(deletedUser, null) && (await countActiveAdminUsers()) <= 1) {
    throw new Error("Keep at least one active admin account. Create another admin before deleting this account.");
  }
  await deleteAdminUser(id);
  if (deletedUser) {
    await logAdminActivity({
      area: "admin",
      action: "deleted",
      entityType: "admin-user",
      entityId: deletedUser.id,
      entityLabel: deletedUser.email,
      summary: `Deleted admin user "${deletedUser.email}".`,
      path: USERS_PATH,
      changedFields: ["Admin user"],
    });
  }
  redirect(`${USERS_PATH}?updated=1`);
}

type InvitationResult = { code: string; error?: never } | { code?: never; error: string };

export async function issuePasskeyInvitation(
  _previous: InvitationResult | null,
  formData: FormData,
): Promise<InvitationResult> {
  const session = await requireAdminManageUsersAccess();
  if (passkeyMode() === "off" || !session.user.email || session.user.isBootstrap) {
    return { error: "Passkey invitations are unavailable." };
  }
  const limit = rateLimit(`admin-passkey-invite:${session.user.id}`, { max: 12, windowMs: 300_000 });
  if (!limit.ok) return { error: "Too many requests. Try again in a few minutes." };
  const password = formData.get("password");
  const id = normalizeField(formData.get("id"));
  if (typeof password !== "string" || !password || !/^[0-9a-f-]{36}$/i.test(id)) {
    return { error: "Enter your admin password and try again." };
  }

  try {
    const issuer = await verifyAdminUserPassword(session.user.email, password);
    if (!issuer || issuer.id !== session.user.id || issuer.role !== "admin") {
      return { error: "Your admin password could not be verified." };
    }
    const { data: user, error: lookupError } = await supabaseAdminClient.from("admin_users")
      .select("id,auth_version").eq("id", id).eq("is_active", true).maybeSingle();
    if (lookupError || !user?.auth_version) return { error: "This account is unavailable." };
    const code = randomUUID();
    const { error } = await supabaseAdminClient.from("admin_passkey_invites").upsert({
      user_id: user.id, auth_version: user.auth_version, code,
      expires_at: new Date(Date.now() + 600_000).toISOString(),
    }, { onConflict: "user_id" });
    if (!error) return { code };
  } catch {
    // Keep backend errors and invitation codes out of client errors and logs.
  }
  return { error: "Could not create a code. Try again." };
}

export async function renamePasskeyDevice(formData: FormData) {
  await requireAdminManageUsersAccess();
  if (passkeyMode() === "off") throw new Error("Passkey settings are unavailable.");
  const userId = normalizeField(formData.get("id"));
  const credentialId = normalizeField(formData.get("credential_id"));
  const deviceName = normalizeField(formData.get("device_name"));
  if (!userId || !credentialId || deviceName.length > 60) throw new Error("Invalid passkey details.");

  const { data, error } = await supabaseAdminClient.from("admin_passkeys")
    .update({ device_name: deviceName || null })
    .eq("user_id", userId).eq("credential_id", credentialId)
    .select("credential_id").maybeSingle();
  if (error || !data) throw new Error("Could not save the passkey name.");
  redirect(`${USERS_PATH}?user=${encodeURIComponent(userId)}&updated=1`);
}
