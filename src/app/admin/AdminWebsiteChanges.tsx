"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { AdminActivityFeed } from "./AdminActivityFeed";
import type { AdminActivityEntry } from "@/lib/adminActivity";

const INITIAL_CHANGE_COUNT = 5;

export function AdminWebsiteChanges({
  entries,
}: {
  entries: AdminActivityEntry[];
}) {
  const [expanded, setExpanded] = useState(false);
  const visibleEntries = expanded ? entries : entries.slice(0, INITIAL_CHANGE_COUNT);
  const hasMore = entries.length > INITIAL_CHANGE_COUNT;

  return (
    <section
      className="rounded-2xl border border-zinc-200 bg-white"
      aria-labelledby="website-changes-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
        <div>
          <h2 id="website-changes-heading" className="text-sm font-semibold text-zinc-700">
            Latest website changes
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Content, products, pricing and packaging · updates automatically while this page is open
          </p>
        </div>
        {hasMore ? (
          <button
            type="button"
            onClick={() => setExpanded((current) => !current)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:border-emerald-300 hover:bg-emerald-50"
          >
            {expanded ? "Show latest" : `Show all ${entries.length}`}
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        ) : null}
      </div>
      <div className="border-t border-zinc-100 p-5">
        <AdminActivityFeed entries={visibleEntries} compact />
      </div>
    </section>
  );
}
