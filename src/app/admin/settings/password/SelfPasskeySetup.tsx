"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";

export function SelfPasskeySetup() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");


  async function setup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const password = String(new FormData(form).get("password") ?? "");
    setBusy(true);
    setError("");
    setStatus("");
    let saved = false;
    try {
      const { startRegistration, startAuthentication } = await import("@simplewebauthn/browser");
      async function request<T>(action: string, extra: Record<string, unknown> = {}): Promise<T> {
        const result = await fetch("/api/admin/passkeys/self", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, password, ...extra }),
        });
        if (!result.ok) throw new Error("Request failed");
        return result.json() as Promise<T>;
      }
      const optionsJSON = await request<PublicKeyCredentialCreationOptionsJSON>("register");
      const registered = await startRegistration({ optionsJSON });
      await request("finish", { response: registered });
      saved = true;
      setStatus("Passkey saved. Now confirm it works on your device.");
      const testOptions = await request<PublicKeyCredentialRequestOptionsJSON>("test-options", { credentialId: registered.id });
      const assertion = await startAuthentication({ optionsJSON: testOptions });
      await request("test", { credentialId: registered.id, response: assertion });
      form.reset();
      setStatus("Passkey saved and tested. You can add a separate backup passkey the same way.");
      router.refresh();
    } catch {
      setError(saved
        ? "Your passkey was saved, but the test did not finish. Sign in with it to test it."
        : "Could not complete setup. Check your password and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid gap-4 rounded-xl border border-zinc-200 bg-white p-5 md:max-w-xl">
      <div>
        <h2 className="text-base font-semibold">Passkeys</h2>
        <p className="mt-1 text-sm text-zinc-600">Add and test a passkey on this device.</p>
      </div>
      <form onSubmit={setup} className="grid gap-3">
        <label className="grid gap-1.5 text-sm font-medium">
          Current password
          <input name="password" type="password" autoComplete="current-password" required disabled={busy}
            className="w-full rounded-md border border-zinc-300 px-3 py-2.5 text-base sm:text-sm" />
        </label>
        <div><button type="submit" disabled={busy}
          className="rounded-md bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? "Follow the device prompts…" : "Add and test passkey"}
        </button></div>
      </form>
      {status && <p role="status" className="text-sm text-emerald-800">{status}</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </section>
  );
}
