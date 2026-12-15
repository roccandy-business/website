import { redirect } from "next/navigation";
import { requireAdminRole } from "@/lib/adminAuth";
import { getWebsiteRequestNotificationRecipient } from "@/lib/websiteRequests";
import { saveWebsiteRequestNotificationRecipient } from "./actions";
import { AdminSubmitButton } from "@/components/AdminSubmitButton";

export const dynamic = "force-dynamic";

export default async function WebsiteRequestSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ updated?: string; error?: string }>;
}) {
  const session = await requireAdminRole("admin");
  if (session.user.role !== "admin") redirect("/admin");
  const [recipient, query] = await Promise.all([
    getWebsiteRequestNotificationRecipient(),
    searchParams,
  ]);

  return (
    <section className="max-w-2xl space-y-6">
      <header>
        <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Admin / Settings</p>
        <h1 className="mt-2 admin-page-title text-zinc-900">Request notifications</h1>
        <p className="mt-2 text-sm text-zinc-600">Receive an email whenever someone adds a feature or fix request from the admin dashboard.</p>
      </header>

      <form action={saveWebsiteRequestNotificationRecipient} className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6">
        <label className="block">
          <span className="text-sm font-semibold text-zinc-800">Notification email</span>
          <input name="recipient_email" type="email" required defaultValue={recipient} className="mt-2 w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
        </label>
        <p className="mt-2 text-xs leading-5 text-zinc-500">Screenshots remain private in the admin; the notification confirms whether one was attached.</p>
        {query.error ? <p role="alert" className="mt-4 text-sm font-medium text-rose-700">{query.error}</p> : null}
        {query.updated ? <p role="status" className="mt-4 text-sm font-medium text-emerald-700">Notification email saved.</p> : null}
        <AdminSubmitButton pendingLabel="Saving…" className="mt-5 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900">Save notification email</AdminSubmitButton>
      </form>
    </section>
  );
}
