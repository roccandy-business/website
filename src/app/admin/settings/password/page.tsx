import { getAdminUserById } from "@/lib/adminUsers";
import { AdminUsersView } from "../users/AdminUsersView";
import { AccountTabs } from "../account/AccountTabs";
import { requireAdminSession } from "@/lib/adminAuth";
import { changeOwnPasswordAction, renameOwnPasskey } from "./actions";
import { passkeyMode } from "@/lib/passkeyMode";
import { supabaseAdminClient } from "@/lib/supabase/admin";
import { PasskeyDevices } from "../users/PasskeyDevices";
import { SelfPasskeySetup } from "./SelfPasskeySetup";
import { AdminSubmitButton } from "@/components/AdminSubmitButton";

export const revalidate = 0;
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export default async function AdminPasswordPage({ searchParams }: {
  searchParams?: Promise<{ updated?: string }>;
}) {
  const session = await requireAdminSession();
  const canUsePasskeys = !session.user.isBootstrap && passkeyMode() !== "off";
  const { data: devices, error } = canUsePasskeys
    ? await supabaseAdminClient.from("admin_passkeys")
      .select("credential_id,device_name,created_at,last_used_at")
      .eq("user_id", session.user.id).order("created_at")
    : { data: [], error: null };

  if (session.user.canManageUsers && !session.user.isBootstrap) {
    const [user, params] = await Promise.all([getAdminUserById(session.user.id), searchParams]);
    if (!user) throw new Error("Your account is unavailable.");
    const byUser = new Map();
    if (devices) byUser.set(user.id, devices);
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <AccountTabs active="login" canManageUsers />
        <AdminUsersView users={[user]} selected={user} adding={false} updated={params?.updated === "1"}
          canInvite={canUsePasskeys} isBootstrap={false} currentUserId={session.user.id}
          devices={error ? null : byUser} />
      </div>
    );
  }

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <AccountTabs active="login" canManageUsers={session.user.canManageUsers} />
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Users & login</p>
        <h1 className="admin-page-title text-zinc-900">My sign-in</h1>
        <p className="text-sm text-zinc-600">Manage your password and passkeys.</p>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm md:max-w-xl">
        <div className="space-y-1">
          <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Signed-in account</p>
          <p className="text-sm font-semibold text-zinc-900">
            {session.user.name?.trim() || session.user.email?.trim() || "Admin user"}
          </p>
          {session.user.email ? <p className="text-sm text-zinc-600">{session.user.email}</p> : null}
        </div>
      </div>

      {canUsePasskeys && (
        <section className="grid gap-4 rounded-xl border border-zinc-200 bg-white p-5 md:max-w-xl">
          <h2 className="text-base font-semibold">My passkeys</h2>
          <PasskeyDevices userId={session.user.id} devices={error ? null : devices ?? []} rename={renameOwnPasskey} />
          {!error && <SelfPasskeySetup devices={devices ?? []} />}
        </section>
      )}

      {session.user.isBootstrap ? (
        <div className="max-w-xl rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 shadow-sm">
          <p className="font-semibold">Bootstrap env login detected</p>
          <p className="mt-2 leading-relaxed text-amber-800">
            This temporary login uses the password stored in your environment variables, so it cannot be changed from
            inside the admin panel. Create a normal admin user in <span className="font-semibold">Admin Users</span>,
            then sign in with that account to manage your password here.
          </p>
        </div>
      ) : (
        <form action={changeOwnPasswordAction} className="grid gap-4 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm md:max-w-xl">
          <label className="space-y-1 text-sm text-zinc-700">
            <span className="text-xs text-zinc-500">Current password</span>
            <input
              type="password"
              name="currentPassword"
              autoComplete="current-password"
              className="w-full rounded border border-zinc-200 px-3 py-2 text-sm"
              required
            />
          </label>
          <label className="space-y-1 text-sm text-zinc-700">
            <span className="text-xs text-zinc-500">New password</span>
            <input
              type="password"
              name="newPassword"
              minLength={8}
              autoComplete="new-password"
              className="w-full rounded border border-zinc-200 px-3 py-2 text-sm"
              required
            />
          </label>
          <label className="space-y-1 text-sm text-zinc-700">
            <span className="text-xs text-zinc-500">Confirm new password</span>
            <input
              type="password"
              name="confirmPassword"
              minLength={8}
              autoComplete="new-password"
              className="w-full rounded border border-zinc-200 px-3 py-2 text-sm"
              required
            />
          </label>
          <div>
            <AdminSubmitButton
              type="submit"
              pendingLabel="Updating..."
              className="rounded-md border border-zinc-900 bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800"
            >
              Update password
            </AdminSubmitButton>
          </div>
        </form>
      )}
    </section>
  );
}
