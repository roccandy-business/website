"use client";
import { useState } from "react";
import { AdminLink } from "../AdminNavigationFeedback";
import {
  adminDraftHref,
  type AdminOrderDraftSummary,
} from "@/lib/adminOrderDrafts";
import { discardOrderDraft } from "./draftActions";

export function OrderDraftsList({
  drafts,
  canWrite,
}: {
  drafts: AdminOrderDraftSummary[];
  canWrite: boolean;
}) {
  const [removed, setRemoved] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const visible = drafts.filter((draft) => !removed.includes(draft.id));
  if (!visible.length) return null;
  return (
    <section
      aria-label="Draft orders"
      className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2"
    >
      <h2 className="text-sm font-semibold text-amber-950">
        Draft orders · {visible.length}
      </h2>
      {error && (
        <p role="alert" className="text-sm text-rose-800">
          {error}
        </p>
      )}
      <ul className="divide-y divide-amber-200">
        {visible.map((draft) => (
          <li
            key={draft.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 text-sm"
          >
            {canWrite && !draft.publishing_at ? (
              <AdminLink
                href={adminDraftHref(draft)}
                className="min-w-0 flex-1 break-words font-semibold underline"
              >
                {draft.title}
              </AdminLink>
            ) : (
              <span className="flex-1">{draft.title}</span>
            )}
            <time className="text-xs text-zinc-600" dateTime={draft.updated_at}>
              Saved{" "}
              {new Date(draft.updated_at).toLocaleDateString("en-AU", {
                timeZone: "Australia/Perth",
              })}
            </time>
            {draft.publishing_at && (
              <span role="status">
                Submission in progress — check orders before retrying
              </span>
            )}
            <div className="flex gap-2 text-xs">
              {canWrite && !draft.publishing_at && (
                <button
                  type="button"
                  disabled={busy !== null}
                  className="text-rose-700 underline"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        "Discard this saved draft? The live order, if any, will remain unchanged.",
                      )
                    )
                      return;
                    setBusy(draft.id);
                    setError("");
                    try {
                      const result = await discardOrderDraft(
                        draft.id,
                        draft.revision,
                      );
                      if (result.ok) setRemoved((ids) => [...ids, draft.id]);
                      else setError(result.error);
                    } catch {
                      setError(
                        "Unable to confirm discard. Refresh the schedule before retrying.",
                      );
                    } finally {
                      setBusy(null);
                    }
                  }}
                >
                  Discard
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
