import {
  CheckCircle2,
  CircleAlert,
  Github,
  Globe2,
  Server,
} from "lucide-react";
import { AdminLink } from "./AdminNavigationFeedback";
import { AdminWebsiteChanges } from "./AdminWebsiteChanges";
import { AdminRequestsPanel } from "./AdminRequestsPanel";
import type { WebsiteCodeChange } from "@/lib/websiteChangeLog";
import type { WebsiteRequest } from "@/lib/websiteRequests";
import type { TodayHubData } from "./today/todayModel";

type SystemStatus = {
  name: string;
  detail: string;
  online: boolean;
  checkedAt: string;
  Icon: typeof Globe2;
};

const panel = "rounded-2xl border border-zinc-200 bg-white shadow-[0_2px_6px_rgba(0,0,0,0.02)]";

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Perth",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${value}T00:00:00+08:00`));
}

function timeLabel(value: string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Perth",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export function AdminDashboard({
  data,
  changes,
  codeChangesAvailable,
  websiteOnline,
  websiteCheckedAt,
  requests,
  requestsAvailable,
  canWrite,
}: {
  data: TodayHubData;
  changes: WebsiteCodeChange[];
  codeChangesAvailable: boolean;
  websiteOnline: boolean;
  websiteCheckedAt: string;
  requests: WebsiteRequest[];
  requestsAvailable: boolean;
  canWrite: boolean;
}) {
  const systems: SystemStatus[] = [
    {
      name: "Public website",
      detail: "roccandy.com.au",
      online: websiteOnline,
      checkedAt: websiteCheckedAt,
      Icon: Globe2,
    },
    {
      name: "Admin data",
      detail: "Supabase read successful",
      online: true,
      checkedAt: data.loadedAt,
      Icon: Server,
    },
    {
      name: "Code history",
      detail: "GitHub main branch",
      online: codeChangesAvailable,
      checkedAt: data.loadedAt,
      Icon: Github,
    },
  ];

  return (
    <div className="space-y-6">
      <section className={`${panel} overflow-hidden`} aria-labelledby="system-status-heading">
        <div className="border-b border-zinc-100 px-5 py-4">
          <h2 id="system-status-heading" className="text-sm font-semibold text-zinc-800">System status</h2>
        </div>
        <div className="grid divide-y divide-zinc-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {systems.map(({ name, detail, online, checkedAt, Icon }) => (
            <div key={name} className="flex items-start gap-3 px-5 py-4">
              <span className={`rounded-xl p-2 ${online ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                <Icon size={17} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-900">{name}</p>
                <p className="mt-0.5 text-xs text-zinc-500">{detail}</p>
                <p className={`mt-2 inline-flex items-center gap-1 text-[11px] font-medium ${online ? "text-emerald-700" : "text-rose-700"}`}>
                  {online ? <CheckCircle2 size={13} /> : <CircleAlert size={13} />}
                  {online ? "Available" : "Check required"} · {timeLabel(checkedAt)} AWST
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,0.85fr)]">
        <section className={`${panel} overflow-hidden`} aria-labelledby="production-dates-heading">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4">
            <div>
              <h2 id="production-dates-heading" className="text-sm font-semibold text-zinc-800">Upcoming production dates</h2>
              <p className="mt-1 text-xs text-zinc-500">The next seven days of scheduled production.</p>
            </div>
            <AdminLink href="/admin/orders" className="text-xs font-semibold text-emerald-800 hover:text-emerald-950">Open schedule</AdminLink>
          </div>
          <div className="grid gap-px bg-zinc-100 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
            {data.agenda.map((day, index) => {
              const totalKg = day.batches.reduce((total, batch) => total + batch.weight, 0);
              return (
                <div key={day.date} className="min-h-32 bg-white p-4">
                  <p className="text-xs font-semibold text-zinc-800">{index === 0 ? "Today · " : ""}{dateLabel(day.date)}</p>
                  <p className="mt-3 text-2xl font-semibold tracking-tight text-zinc-900">{day.batches.length}</p>
                  <p className="text-[11px] text-zinc-500">{day.batches.length === 1 ? "scheduled batch" : "scheduled batches"}{totalKg ? ` · ${totalKg.toFixed(1)} kg` : ""}</p>
                  {day.note ? <p className="mt-3 line-clamp-2 text-[11px] leading-4 text-zinc-500">{day.note}</p> : null}
                </div>
              );
            })}
          </div>
        </section>

        <AdminRequestsPanel requests={requests} available={requestsAvailable} canWrite={canWrite} />
      </div>

      <AdminWebsiteChanges changes={changes} />
    </div>
  );
}
