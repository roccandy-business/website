"use client";

import type { PasskeyMode } from "@/lib/passkeyMode";
import { AdminSubmitButton } from "@/components/AdminSubmitButton";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

export function LoginForm({ mode = "off" }: { mode?: PasskeyMode }) {
  const [action, setAction] = useState(mode === "required" ? "login" : "password");
  const [notice, setNotice] = useState("");
  const searchParams = useSearchParams();
  const errorParam = searchParams.get("error");
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setFormError(null);
    const data = new FormData(e.currentTarget);
    const email = data.get("email");
    const password = data.get("password");
    setNotice("");
    try {
      let assertion = "";
      if (action !== "password") {
        const { startAuthentication, startRegistration } = await import("@simplewebauthn/browser");
        const request = async (step: string, extra: Record<string, unknown> = {}) => {
          const result = await fetch("/api/auth/passkeys", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: step, email, password, ...extra }),
          });
          if (!result.ok) throw new Error("Passkey unavailable");
          return result.json();
        };
        if (action === "register") {
          const optionsJSON = await request(action, { invite: String(data.get("invite")).trim() });
          const response = await startRegistration({ optionsJSON });
          await request("finish", { response });
          setNotice("Passkey saved. Sign in with it now to check it works. Use a separate invitation for your backup.");
          setAction("login");
          return;
        }
        const optionsJSON = await request(action);
        assertion = JSON.stringify(await startAuthentication({ optionsJSON }));
      }
      const res = await signIn("credentials", { redirect: false, email, password, assertion, callbackUrl: "/admin" });
      if (!res?.ok || res.error || !res.url) throw new Error("Sign-in failed");
      window.location.href = res.url;
    } catch {
      setFormError(action === "register"
        ? "Could not add this passkey. Check your details and request a fresh invitation if needed."
        : "Sign-in unsuccessful. Check your details and try again.");
    } finally {
      setLoading(false);
    }
  };

  const hasError = formError || errorParam;

  return (
    <main className="min-h-screen bg-white text-zinc-900">
      <div className="mx-auto max-w-md px-6 py-16 space-y-6">
        <div className="space-y-2 text-center">
          <p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Admin</p>
          <h1 className="admin-page-title">Sign in</h1>
          <p className="text-sm text-zinc-600">
            Enter the admin email and password to access pricing, packaging, labels, and settings.
          </p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          {mode !== "off" && (
            <label className="block text-sm font-medium text-zinc-700">
              Sign-in method
              <select className="mt-2 w-full rounded border border-zinc-200 px-3 py-2"
                value={action} disabled={loading}
                onChange={(event) => { setAction(event.target.value); setFormError(null); setNotice(""); }}>
                {mode === "enrol" && <option value="password">Password during enrolment</option>}
                <option value="login">Password and passkey</option>
                <option value="register">Add a passkey with an invitation</option>
              </select>
            </label>
          )}
          {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
          <label className="block text-sm font-medium text-zinc-700">
            Email
            <input
              type="email"
              name="email"
              className="mt-2 w-full rounded border border-zinc-200 px-3 py-2 text-sm"
              placeholder="admin@example.com"
              required
            />
          </label>
          <label className="block text-sm font-medium text-zinc-700">
            Password
            <input
              type="password"
              name="password"
              className="mt-2 w-full rounded border border-zinc-200 px-3 py-2 text-sm"
              placeholder="Admin password"
              required
            />
          </label>
          {action === "register" && (
            <label className="block text-sm font-medium text-zinc-700">
              Single-use invitation
              <input name="invite" type="password" autoComplete="off" required
                className="mt-2 w-full rounded border border-zinc-200 px-3 py-2" />
              <span className="mt-2 block text-xs">For a backup, use a separate device or security key.</span>
            </label>
          )}
          {hasError && (
            <p role="alert" className="text-sm text-red-600">{formError ?? "Incorrect email or password."}</p>
          )}
          <AdminSubmitButton
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-zinc-900 px-3 py-2 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {loading ? "Please wait…" : action === "register" ? "Add passkey" : "Sign in"}
          </AdminSubmitButton>
        </form>
      </div>
    </main>
  );
}
