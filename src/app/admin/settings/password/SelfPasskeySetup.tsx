"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";

type PasskeyOption = { credential_id: string; device_name: string | null };

export function SelfPasskeySetup({ devices }: { devices: PasskeyOption[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");


  async function setup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const password = String(values.get("password") ?? "");
    const credentialId = String(values.get("credentialId") ?? "");
    const testing = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "test";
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
      if (testing) {
        const optionsJSON = await request<PublicKeyCredentialRequestOptionsJSON>("test-options", { credentialId });
        const assertion = await startAuthentication({ optionsJSON });
        await request("test", { credentialId, response: assertion });
        form.reset();
        setStatus("Passkey tested successfully.");
        router.refresh();
        return;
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
      setStatus("");
      setError(saved
        ? "Your passkey was saved, but the test did not finish. Select it and try the test again."
        : testing ? "Could not test this passkey. Check your password and try again."
        : "Could not complete setup. Check your password and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      <form onSubmit={setup} className="grid gap-3">
        <label className="grid gap-1.5 text-sm font-medium">
          Current password
          <input name="password" type="password" autoComplete="current-password" required disabled={busy}
            className="w-full rounded-md border border-zinc-300 px-3 py-2.5 text-base sm:text-sm" />
        </label>
        {devices.length > 0 && (
          <label className="grid gap-1.5 text-sm font-medium">
            Passkey to test
            <select name="credentialId" disabled={busy} className="w-full rounded-md border border-zinc-300 px-3 py-2.5 text-base sm:text-sm">
              {devices.map((device, index) => <option key={device.credential_id} value={device.credential_id}>{device.device_name || `Unnamed passkey ${index + 1}`}</option>)}
            </select>
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" value="add" disabled={busy}
            className="rounded-md bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? "Follow the device prompts…" : "Add and test passkey"}
          </button>
          {devices.length > 0 && <button type="submit" value="test" disabled={busy}
            className="rounded-md border border-zinc-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">
            Test selected passkey
          </button>}
        </div>
      </form>
      {status && <p role="status" className="text-sm text-emerald-800">{status}</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
