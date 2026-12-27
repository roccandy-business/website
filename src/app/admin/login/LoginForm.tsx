"use client";

import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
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
        const request = async <T,>(step: string, extra: Record<string, unknown> = {}) => {
          const result = await fetch("/api/auth/passkeys", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: step, email, password, ...extra }),
          });
          if (!result.ok) throw new Error("Passkey unavailable");
          return result.json() as Promise<T>;
        };
        if (action === "register") {
          const optionsJSON = await request<PublicKeyCredentialCreationOptionsJSON>(action, { invite: String(data.get("invite")).trim() });
          const response = await startRegistration({ optionsJSON });
          await request("finish", { response });
          setNotice("Passkey saved. Sign in with it now to check it works. Use a separate invitation for your backup.");
          setAction("login");
          return;
        }
        const optionsJSON = await request<PublicKeyCredentialRequestOptionsJSON>(action);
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

  const isRegistering = action === "register";
  const usesPasskey = action === "login";
  const baseAction = mode === "required" ? "login" : "password";
  const changeAction = (next: "password" | "login" | "register") => {
    setAction(next);
    setNotice("");
    setFormError(null);
  };
  const fieldClass = "block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-950 outline-none focus:border-zinc-700 focus:ring-2 focus:ring-zinc-200";
  const linkClass = "min-h-10 rounded px-1 text-sm font-medium text-zinc-700 underline underline-offset-4 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50";

  return (
    <main className="grid min-h-svh place-items-center bg-zinc-50 px-5 py-10 text-zinc-950">
      <section aria-labelledby="sign-in-title" className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
        <p className="text-sm font-semibold text-zinc-600">Roc Candy Admin</p>
        <h1 id="sign-in-title" className="mt-2 text-3xl font-semibold tracking-tight">
          {isRegistering ? "Add a passkey" : "Sign in"}
        </h1>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
          <div className="space-y-1.5">
            <label htmlFor="admin-email" className="text-sm font-medium">Email</label>
            <input id="admin-email" name="email" type="email" autoComplete="username"
              autoCapitalize="none" spellCheck={false} className={fieldClass} required />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="admin-password" className="text-sm font-medium">Password</label>
            <input id="admin-password" name="password" type="password" autoComplete="current-password"
              className={fieldClass} required />
          </div>
          {isRegistering && (
            <div className="space-y-1.5">
              <label htmlFor="admin-invite" className="text-sm font-medium">Invitation code</label>
              <input id="admin-invite" name="invite" type="password" autoComplete="off"
                className={fieldClass} required />
            </div>
          )}
          {(formError || errorParam && !isRegistering) && (
            <p role="alert" className="text-sm text-red-700">{formError ?? "Sign-in failed. Check your details and try again."}</p>
          )}
          <AdminSubmitButton type="submit" disabled={loading}
            className="w-full rounded-lg bg-zinc-900 px-4 py-3 text-sm font-semibold text-white hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60">
            {loading ? "Working…" : isRegistering ? "Add passkey" : usesPasskey ? "Sign in with passkey" : "Sign in"}
          </AdminSubmitButton>
        </form>
        {mode !== "off" && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 border-t border-zinc-100 pt-2">
            {isRegistering ? (
              <button type="button" disabled={loading} onClick={() => changeAction(baseAction)} className={linkClass}>
                Back to sign in
              </button>
            ) : (
              <>
                {mode === "enrol" && (
                  <button type="button" disabled={loading} onClick={() => changeAction(usesPasskey ? "password" : "login")} className={linkClass}>
                    {usesPasskey ? "Use password only" : "Use a passkey"}
                  </button>
                )}
                <button type="button" disabled={loading} onClick={() => changeAction("register")} className={linkClass}>
                  Add a passkey
                </button>
              </>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
