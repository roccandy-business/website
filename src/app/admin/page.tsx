import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { AdminLink } from "./AdminNavigationFeedback";
import { AdminDashboard } from "./AdminDashboard";
import { buildAdminNavSections, isSeoFocusedUser } from "./adminNavigation";
import { requireAdminSession } from "@/lib/adminAuth";
import { listRecentWebsiteCodeChanges } from "@/lib/websiteChangeLog";
import { getPublicWebsiteStatus } from "@/lib/websiteStatus";
import { listWebsiteRequests } from "@/lib/websiteRequests";
import { getCachedTodayHub } from "./adminWorkspaceData";

export const metadata: Metadata = { title: "Today | Roc Candy Admin" };
export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const session = await requireAdminSession();
  if (session.user.role === "production") redirect("/admin/production");
  if (isSeoFocusedUser(session.user)) {
    const content = buildAdminNavSections(session.user).find(
      (section) => section.key === "content-seo",
    );
    return (
      <section className="space-y-6">
        <header>
          <p className="text-xs font-medium text-emerald-700">
            Roc Candy · website workspace
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Make the website shine.
          </h1>
          <p className="mt-2 text-sm text-zinc-500">
            Your content and publishing tools, all in one place.
          </p>
        </header>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {content?.items.map((item) => (
            <AdminLink
              key={item.href}
              href={item.href}
              className="flex min-w-0 items-start justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-6 hover:border-emerald-400"
            >
              <span>
                <span className="block text-base font-semibold text-zinc-900">
                  {item.label}
                </span>
                <span className="mt-2 block text-sm leading-6 text-zinc-500">
                  {item.description}
                </span>
              </span>
              <ArrowUpRight size={18} className="shrink-0 text-emerald-700" />
            </AdminLink>
          ))}
        </div>
      </section>
    );
  }

  const [data, codeChanges, websiteStatus, requests] = await Promise.all([
    getCachedTodayHub(),
    session.user.role === "admin"
      ? listRecentWebsiteCodeChanges()
          .then((changes) => ({ changes, unavailable: false }))
          .catch(() => ({ changes: [], unavailable: true }))
      : Promise.resolve(null),
    getPublicWebsiteStatus(),
    listWebsiteRequests().then((items) => ({ items, unavailable: false })).catch(() => ({ items: [], unavailable: true })),
  ]);
  return (
    <AdminDashboard
      data={data}
      changes={codeChanges?.changes ?? []}
      codeChangesAvailable={Boolean(codeChanges && !codeChanges.unavailable)}
      websiteOnline={websiteStatus.online}
      websiteCheckedAt={websiteStatus.checkedAt}
      requests={requests.items}
      requestsAvailable={!requests.unavailable}
      canWrite={session.user.canWrite}
    />
  );
}
