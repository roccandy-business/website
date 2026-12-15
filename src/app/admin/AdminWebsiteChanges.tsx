"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import type { WebsiteCodeChange } from "@/lib/websiteChangeLog";

const INITIAL_CHANGE_COUNT = 5;

export function AdminWebsiteChanges({
  changes,
}: {
  changes: WebsiteCodeChange[];
}) {
  const [expanded, setExpanded] = useState(false);
  const visibleChanges = expanded ? changes : changes.slice(0, INITIAL_CHANGE_COUNT);
  const hasMore = changes.length > INITIAL_CHANGE_COUNT;

  return (
    <section
      className="rounded-2xl border border-zinc-200 bg-white"
      aria-labelledby="website-changes-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
        <div>
          <h2 id="website-changes-heading" className="text-sm font-semibold text-zinc-700">
            Latest website code changes
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Recent commits to the website · updates automatically while this page is open
          </p>
        </div>
        {hasMore ? (
          <button
            type="button"
            onClick={() => setExpanded((current) => !current)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:border-emerald-300 hover:bg-emerald-50"
          >
            {expanded ? "Show latest" : `Show all ${changes.length}`}
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        ) : null}
      </div>
      <div className="border-t border-zinc-100 p-5">
        {visibleChanges.length === 0 ? (
          <p className="text-sm text-zinc-500">No website code changes found yet.</p>
        ) : (
          <div className="space-y-2">
            {visibleChanges.map((change) => (
              <a
                key={change.id}
                href={change.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-start justify-between gap-3 rounded-2xl border border-zinc-200 bg-zinc-50/70 px-3 py-2.5 transition hover:border-zinc-300 hover:bg-zinc-100"
              >
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium leading-snug text-zinc-900">
                    {change.summary}
                  </span>
                  <span className="mt-1 block text-xs text-zinc-500">
                    {change.author} · {formatTimestamp(change.committedAt)} · {change.id.slice(0, 7)}
                  </span>
                </span>
                <ExternalLink size={15} className="mt-0.5 shrink-0 text-zinc-500" aria-hidden="true" />
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function formatTimestamp(value: string) {
  try {
    return new Intl.DateTimeFormat("en-AU", {
      timeZone: "Australia/Perth",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(value));
  } catch {
    return value;
  }
}
