"use client";

import { useActionState, useState } from "react";
import { AdminSubmitButton } from "@/components/AdminSubmitButton";
import { issuePasskeyInvitation } from "./actions";

export function PasskeyInvitation({ userId }: { userId: string }) {
  const [state, issue, pending] = useActionState(issuePasskeyInvitation, null);
  const [copiedToken, setCopiedToken] = useState<string>();
  const invitation = !pending && state?.code ? state : null;

  return (
    <details>
      <summary className="cursor-pointer rounded text-sm font-medium text-emerald-800 hover:underline">
        Create passkey invitation
      </summary>
      <form action={issue} className="mt-3 flex max-w-sm flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={userId} />
        <label className="grid flex-1 gap-1 text-sm font-medium">
          Your admin password
          <input name="password" type="password" autoComplete="current-password" required
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm" />
        </label>
        <AdminSubmitButton type="submit" pendingLabel="Creating…" className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-semibold">
          Create code
        </AdminSubmitButton>
      </form>
      {!pending && state?.error && <p role="alert" className="mt-2 text-sm text-red-700">{state.error}</p>}
      {invitation && (
        <div role="status" className="mt-3 space-y-2">
          <p className="text-xs text-zinc-600">Valid for 10 minutes. Give this code directly to the user. Each passkey needs a fresh code.</p>
          <div className="flex flex-wrap gap-2">
            <input aria-label="Passkey invitation code" value={invitation.code} readOnly
              className="min-w-0 flex-1 rounded-md border border-zinc-300 px-3 py-2 font-mono text-sm" />
            <button type="button" className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-semibold"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(invitation.code);
                  setCopiedToken(invitation.code);
                } catch {
                  setCopiedToken(undefined);
                }
              }}>
              {copiedToken === invitation.code ? "Copied" : "Copy code"}
            </button>
          </div>
        </div>
      )}
    </details>
  );
}
