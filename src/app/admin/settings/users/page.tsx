import { redirect } from "next/navigation";
import { listAdminUsers } from "@/lib/adminUsers";
import { requireAdminSession } from "@/lib/adminAuth";
import { passkeyMode } from "@/lib/passkeyMode";
import { supabaseAdminClient } from "@/lib/supabase/admin";
import { AccountTabs } from "../account/AccountTabs";
import { AdminUsersView } from "./AdminUsersView";
import type { PasskeyDevice } from "./PasskeyDevices";

export const revalidate = 0;
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

type SearchParams = Promise<{ updated?: string; user?: string; new?: string }>;

export default async function AdminUsersPage({ searchParams }: { searchParams?: SearchParams }) {
  const session = await requireAdminSession();
  if (!session.user.canManageUsers) redirect("/admin");

  const [params, users] = await Promise.all([searchParams, listAdminUsers()]);
  const selected = users.find(user => user.id === params?.user);
  const adding = params?.new === "1";
  if (!adding && selected?.id === session.user.id && !session.user.isBootstrap) {
    const updated = params?.updated === "1" ? "?updated=1" : "";
    redirect(`/admin/settings/password${updated}`);
  }
  const canInvite = passkeyMode() !== "off" && !session.user.isBootstrap;
  const ids = adding ? [] : selected ? [selected.id] : users.map(user => user.id);
  const { data: devices, error } = canInvite && ids.length
    ? await supabaseAdminClient.from("admin_passkeys")
      .select("user_id,credential_id,device_name,created_at,last_used_at")
      .in("user_id", ids).order("created_at")
    : { data: [], error: null };
  const devicesByUser = new Map<string, PasskeyDevice[]>();
  for (const { user_id, ...device } of devices ?? []) {
    const existing = devicesByUser.get(user_id);
    if (existing) existing.push(device);
    else devicesByUser.set(user_id, [device]);
  }
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AccountTabs active="users" canManageUsers={session.user.canManageUsers} />
      <AdminUsersView users={users} selected={selected} adding={adding} updated={params?.updated === "1"}
      canInvite={canInvite} isBootstrap={Boolean(session.user.isBootstrap)} currentUserId={session.user.id}
      devices={error ? null : devicesByUser} />
    </div>
  );
}
