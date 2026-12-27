import Link from "next/link";
import { AdminSubmitButton } from "@/components/AdminSubmitButton";
import type { AdminUserRecord } from "@/lib/adminUsers";
import {
  addAdminUser, deleteAdminUserAction, resetAdminUserPassword, updateAdminUserAction,
} from "./actions";
import { BirthdayField } from "./BirthdayField";
import { PasskeyDevices, type PasskeyDevice } from "./PasskeyDevices";
import { SelfPasskeySetup } from "../password/SelfPasskeySetup";
import { changeOwnPasswordAction, renameOwnPasskey } from "../password/actions";

export type DirectoryUser = Pick<AdminUserRecord, "id" | "email" | "display_name" | "role" | "is_active" | "birthday">;
type Props = {
  users: DirectoryUser[];
  selected?: DirectoryUser;
  adding: boolean;
  updated: boolean;
  canInvite: boolean;
  isBootstrap: boolean;
  currentUserId: string;
  devices: Map<string, PasskeyDevice[]> | null;
  path?: string;
};

const roles = {
  viewer: "Viewer",
  seo: "SEO",
  production: "Production",
  editor: "Editor",
  admin: "Admin",
} as const;
const field = "block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 sm:text-sm";
const label = "grid gap-1.5 text-sm font-medium text-zinc-700";
const primary = "inline-flex min-h-10 items-center justify-center rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800";
const secondary = "inline-flex min-h-10 items-center justify-center rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2";
const panel = "rounded-xl border border-zinc-200 bg-white";

function RoleField({ initial = "viewer" }: { initial?: DirectoryUser["role"] }) {
  return (
    <div className={label}>
      <label htmlFor="admin-user-role">Role</label>
      <select id="admin-user-role" name="role" defaultValue={initial} className={field}>
        {Object.entries(roles).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </div>
  );
}

function AccountStatus({ active }: { active: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-zinc-700">
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-700" : "bg-zinc-400"}`} />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export function AdminUsersView({
  users, selected, adding, updated, canInvite, isBootstrap, currentUserId, devices,
  path = "/admin/settings/users",
}: Props) {
  const detail = adding || selected;
  const name = selected?.display_name || selected?.email;
  const selectedDevices = selected && devices ? devices.get(selected.id) ?? [] : null;

  return (
    <section className="mx-auto max-w-5xl space-y-6 pb-12">
      <header>
        {detail && (
          <Link href={path} className="mb-3 inline-flex min-h-9 items-center gap-2 rounded text-sm font-medium text-zinc-700 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2">
            <span aria-hidden="true">←</span> Admin users
          </Link>
        )}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl">
              {adding ? "Add user" : name || "Admin users"}
            </h1>
            {selected?.display_name && <p className="mt-1 break-all text-sm text-zinc-600">{selected.email}</p>}
          </div>
          {!detail && <Link href={`${path}?new=1`} className={primary}>Add user</Link>}
        </div>
      </header>

      {isBootstrap && <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        Create a permanent admin account and sign in with it before removing the bootstrap login.
      </p>}
      {updated && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">Changes saved.</p>}

      {adding ? (
        <form action={addAdminUser} className={`${panel} max-w-xl space-y-5 p-5 sm:p-6`}>
          <label className={label}>
            Email
            <input name="email" type="email" autoComplete="off" required className={field} />
          </label>
          <label className={label}>
            Display name
            <input name="display_name" type="text" autoComplete="off" className={field} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <RoleField />
            <BirthdayField />
          </div>
          <label className={label}>
            Password
            <input name="password" type="password" autoComplete="new-password" minLength={8} required className={field}
              aria-describedby="password-length" />
            <span id="password-length" className="text-xs font-normal text-zinc-600">At least 8 characters</span>
          </label>
          <div className="flex items-center gap-3 border-t border-zinc-100 pt-4">
            <AdminSubmitButton type="submit" className={primary}>Create user</AdminSubmitButton>
            <Link href={path} className={secondary}>Cancel</Link>
          </div>
        </form>
      ) : selected ? (
        <div className="grid items-start gap-5 md:grid-cols-2">
          <form action={updateAdminUserAction} className={`${panel} space-y-4 p-5`}>
            <h2 className="text-base font-semibold">Account details</h2>
            <input type="hidden" name="id" value={selected.id} />
            <label className={label}>
              Display name
              <input name="display_name" type="text" defaultValue={selected.display_name ?? ""} className={field} />
            </label>
            <RoleField initial={selected.role} />
            <BirthdayField defaultValue={selected.birthday} />
            <label className="flex items-center gap-2 text-sm font-medium text-zinc-800">
              <input type="checkbox" name="is_active" defaultChecked={selected.is_active} className="h-4 w-4 accent-emerald-800" />
              Active account
            </label>
            <AdminSubmitButton type="submit" className={primary}>Save changes</AdminSubmitButton>
          </form>

          <div className="min-w-0 space-y-5">
            {canInvite && (
              <section aria-labelledby="passkeys-title" className={`${panel} space-y-4 p-5`}>
                <h2 id="passkeys-title" className="text-base font-semibold">Passkeys</h2>
                <PasskeyDevices userId={selected.id} devices={selectedDevices}
                  rename={selected.id === currentUserId ? renameOwnPasskey : undefined} />
                {selected.id === currentUserId && selectedDevices && (
                  <div className="border-t border-zinc-200 pt-4"><SelfPasskeySetup devices={selectedDevices} /></div>
                )}
                {selected.id !== currentUserId && selected.is_active && (
                  <p className="text-sm text-zinc-600">This user can add and test their own passkeys under My login.</p>
                )}
              </section>
            )}
            <section aria-labelledby="password-title" className={`${panel} space-y-3 p-5`}>
              <h2 id="password-title" className="text-base font-semibold">Password</h2>
              <details>
                <summary className="cursor-pointer rounded text-sm font-medium text-emerald-800">{selected.id === currentUserId ? "Change password" : "Reset password"}</summary>
                {selected.id === currentUserId ? (
                  <form action={changeOwnPasswordAction} className="mt-4 space-y-3">
                    <label className={label}>Current password
                      <input name="currentPassword" type="password" autoComplete="current-password" required className={field} />
                    </label>
                    <label className={label}>New password
                      <input name="newPassword" type="password" autoComplete="new-password" minLength={8} required className={field} />
                    </label>
                    <label className={label}>Confirm new password
                      <input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required className={field} />
                    </label>
                    <AdminSubmitButton type="submit" className={secondary}>Save password</AdminSubmitButton>
                  </form>
                ) : (
                  <form action={resetAdminUserPassword} className="mt-4 space-y-3">
                    <input type="hidden" name="id" value={selected.id} />
                    <label className={label}>New password
                      <input name="password" type="password" autoComplete="new-password" minLength={8} required className={field} />
                    </label>
                    <AdminSubmitButton type="submit" className={secondary}>Save password</AdminSubmitButton>
                  </form>
                )}
              </details>
            </section>
            {selected.id !== currentUserId && (
              <form action={deleteAdminUserAction}>
                <input type="hidden" name="id" value={selected.id} />
                <AdminSubmitButton type="submit" confirmMessage={`Delete the account for ${selected.email}?`}
                  className="rounded-md px-1 py-2 text-sm font-medium text-red-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
                  Delete user
                </AdminSubmitButton>
              </form>
            )}
          </div>
        </div>
      ) : (
        <div className={`${panel} overflow-hidden`}>
          <table className="w-full table-fixed text-left">
            <caption className="sr-only">Administrator accounts, roles, access status and passkeys</caption>
            <thead className="sr-only border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600 sm:not-sr-only">
              <tr>
                <th scope="col" className="px-3 py-3 sm:px-5">User</th>
                <th scope="col" className="hidden w-24 px-3 py-3 sm:table-cell lg:w-28">Role</th>
                <th scope="col" className="hidden w-24 px-3 py-3 md:table-cell lg:w-28">Status</th>
                {canInvite && <th scope="col" className="hidden w-28 px-3 py-3 sm:table-cell lg:w-40">Passkeys</th>}
                <th scope="col" className="w-20 px-3 py-3 sm:w-24 sm:px-5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {users.map(user => {
                const count = devices?.get(user.id)?.length ?? 0;
                const userName = user.display_name || user.email;
                const access = devices === null ? "Unavailable" : count ? `${count} enrolled` : "None enrolled";
                return (
                  <tr key={user.id} className="hover:bg-zinc-50/70">
                    <th scope="row" className="px-3 py-3.5 align-middle font-normal sm:px-5">
                      <div className="break-words text-sm font-semibold text-zinc-950">{userName}</div>
                      {user.display_name && <div className="mt-0.5 break-all text-sm text-zinc-600">{user.email}</div>}
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600 md:hidden">
                        <span className="sm:hidden">{roles[user.role]} <span aria-hidden="true">·</span></span>
                        <span>{user.is_active ? "Active" : "Inactive"}</span>
                        {canInvite && <span className="sm:hidden">· {devices === null ? "Passkeys unavailable" : `${count} ${count === 1 ? "passkey" : "passkeys"}`}</span>}
                      </div>
                    </th>
                    <td className="hidden px-3 py-3.5 text-sm text-zinc-700 sm:table-cell">{roles[user.role]}</td>
                    <td className="hidden px-3 py-3.5 md:table-cell"><AccountStatus active={user.is_active} /></td>
                    {canInvite && <td className="hidden px-3 py-3.5 text-sm text-zinc-600 sm:table-cell">{access}</td>}
                    <td className="px-3 py-3.5 text-right sm:px-5">
                      <Link href={`${path}?user=${encodeURIComponent(user.id)}`} aria-label={`Manage ${userName}`}
                        className="inline-flex min-h-10 items-center rounded text-sm font-semibold text-emerald-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2">
                        Manage
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!users.length && <p className="px-5 py-8 text-center text-sm text-zinc-600">No accounts yet. Use Add user to create one.</p>}
        </div>
      )}
    </section>
  );
}
