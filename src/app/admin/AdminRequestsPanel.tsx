"use client";

import { useActionState, useEffect, useRef } from "react";
import { Bug, Camera, ChevronDown, Lightbulb, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { AdminSubmitButton } from "@/components/AdminSubmitButton";
import {
  createWebsiteRequest,
  updateWebsiteRequestStatus,
  websiteRequestInitialState,
} from "./websiteRequestActions";
import type { WebsiteRequest, WebsiteRequestStatus } from "@/lib/websiteRequests";

const statusLabels: Record<WebsiteRequestStatus, string> = {
  open: "Open",
  "in-progress": "In progress",
  done: "Done",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Perth",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function AdminRequestsPanel({
  requests,
  available,
  canWrite,
}: {
  requests: WebsiteRequest[];
  available: boolean;
  canWrite: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction] = useActionState(createWebsiteRequest, websiteRequestInitialState);

  useEffect(() => {
    if (!state.success) return;
    formRef.current?.reset();
    router.refresh();
  }, [router, state.success]);

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white shadow-[0_2px_6px_rgba(0,0,0,0.02)]" aria-labelledby="website-requests-heading">
      <div className="border-b border-zinc-100 px-5 py-4">
        <h2 id="website-requests-heading" className="text-sm font-semibold text-zinc-800">Feature &amp; fix requests</h2>
        <p className="mt-1 text-xs text-zinc-500">Capture website changes here, then work through them from open to done.</p>
      </div>

      {canWrite ? (
        <form ref={formRef} action={formAction} className="border-b border-zinc-100 p-5">
          <div className="grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <label>
              <span className="sr-only">Request type</span>
              <select name="request_type" defaultValue="feature" className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-800">
                <option value="feature">Feature request</option>
                <option value="fix">Fix request</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Request title</span>
              <input name="title" required maxLength={180} placeholder="What would you like changed?" className="w-full rounded-lg border border-zinc-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
            </label>
          </div>
          <label className="mt-3 block">
            <span className="sr-only">Helpful detail</span>
            <textarea name="details" maxLength={4000} rows={3} placeholder="Add any helpful context, expected result, or steps to reproduce." className="w-full resize-y rounded-lg border border-zinc-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100" />
          </label>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-600 hover:text-zinc-900">
              <Camera size={15} className="text-zinc-500" />
              <span>Add screenshot</span>
              <input name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" />
            </label>
            <AdminSubmitButton pendingLabel="Adding…" className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900">
              <Send size={14} /> Add request
            </AdminSubmitButton>
          </div>
          <p className="mt-2 text-[11px] text-zinc-400">Optional PNG, JPG, or WebP screenshot, up to 5MB. Screenshots stay private to admin users.</p>
          {state.error ? <p role="alert" className="mt-3 text-xs font-medium text-rose-700">{state.error}</p> : null}
          {state.success ? <p role="status" className="mt-3 text-xs font-medium text-emerald-700">{state.success}</p> : null}
        </form>
      ) : null}

      {!available ? (
        <p className="p-5 text-sm text-zinc-500">Requests will appear here once the request-board database migration has been applied.</p>
      ) : requests.length === 0 ? (
        <p className="p-5 text-sm text-zinc-500">No requests yet. Add the first feature or fix above.</p>
      ) : (
        <div className="divide-y divide-zinc-100">
          {requests.map((request) => (
            <article key={request.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ${request.requestType === "fix" ? "bg-rose-50 text-rose-700" : "bg-sky-50 text-sky-700"}`}>
                    {request.requestType === "fix" ? <Bug size={11} /> : <Lightbulb size={11} />}
                    {request.requestType}
                  </span>
                  <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${request.status === "done" ? "bg-emerald-50 text-emerald-700" : request.status === "in-progress" ? "bg-amber-50 text-amber-700" : "bg-zinc-100 text-zinc-600"}`}>
                    {statusLabels[request.status]}
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-semibold text-zinc-900">{request.title}</h3>
                {request.details ? <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-zinc-600">{request.details}</p> : null}
                <p className="mt-2 text-[11px] text-zinc-400">{request.createdByName || request.createdByEmail || "Admin"} · {formatDate(request.createdAt)}</p>
                {request.screenshotPath ? (
                  <a href={`/api/admin/website-requests/${request.id}/screenshot`} target="_blank" rel="noreferrer" className="mt-3 inline-block overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
                    {/* This private route requires the browser session cookie, so Next's server image optimizer cannot fetch it. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/admin/website-requests/${request.id}/screenshot`} alt={`Screenshot for ${request.title}`} className="max-h-44 max-w-full object-contain" />
                  </a>
                ) : null}
              </div>
              {canWrite ? (
                <form action={updateWebsiteRequestStatus} className="flex shrink-0 items-center gap-1">
                  <input type="hidden" name="id" value={request.id} />
                  <label className="sr-only" htmlFor={`status-${request.id}`}>Request status</label>
                  <select id={`status-${request.id}`} name="status" defaultValue={request.status} className="rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-700">
                    {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                  <AdminSubmitButton aria-label={`Save status for ${request.title}`} className="rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-600 hover:border-zinc-400 hover:text-zinc-900"><ChevronDown size={14} /></AdminSubmitButton>
                </form>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
