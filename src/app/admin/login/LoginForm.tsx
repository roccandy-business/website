"use client";

import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import type { PasskeyMode } from "@/lib/passkeyMode";
import Image from "next/image";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

export function LoginForm({ mode = "off" }: { mode?: PasskeyMode }) {
  const [isRegistering, setIsRegistering] = useState(false);
  const [preferPasskey, setPreferPasskey] = useState(false);
  const [notice, setNotice] = useState("");
  const searchParams = useSearchParams();
  const errorParam = searchParams.get("error");
  const [pending, setPending] = useState<"password" | "login" | "register" | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const wantsPasskey = submitter?.getAttribute("value") === "passkey" ||
      (preferPasskey && submitter?.getAttribute("value") !== "password");
    const action = isRegistering ? "register" :
      mode === "required" || wantsPasskey ? "login" : "password";
    setPending(action);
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
          setNotice("Passkey saved. Sign in to test it.");
          setIsRegistering(false);
          setPreferPasskey(true);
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
      setPending(null);
    }
  };

  const usePasskey = mode === "required" || preferPasskey;
  const primaryAction = isRegistering ? "register" : usePasskey ? "login" : "password";
  const title = isRegistering ? "Set up a passkey" : "Sign in";
  const field = "mt-1.5 block w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-3 text-base outline-none focus:border-zinc-800 focus:ring-2 focus:ring-zinc-200";
  const button = "w-full rounded-lg px-4 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60";

  function showRegistration(show: boolean) {
    setIsRegistering(show);
    setPreferPasskey(false);
    setNotice("");
    setFormError(null);
  }

  return (
    <main className="min-h-svh bg-white px-6 pb-12 pt-16 text-zinc-950 sm:pt-[14vh]">
      <section aria-labelledby="sign-in-title" className="mx-auto w-full max-w-[22rem]">
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <Image src="/branding/admin-favicon.svg" alt="" width={28} height={28} unoptimized />
          Roc Candy
        </div>
        <h1 id="sign-in-title" className="mt-5 text-[2rem] leading-tight font-semibold tracking-tight">{title}</h1>
        {isRegistering && <p className="mt-2 text-sm text-zinc-600">Use the code from your admin to add a passkey.</p>}
        <form onSubmit={handleSubmit} aria-busy={Boolean(pending)} className="mt-6 space-y-4">
          {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
          <label className="block text-sm font-medium">
            Email
            <input name="email" type="email" autoComplete="username" autoCapitalize="none"
              spellCheck={false} className={field} required />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input name="password" type="password" autoComplete="current-password" className={field} required />
          </label>
          {isRegistering && (
            <label className="block text-sm font-medium">
              Invitation code
              <input name="invite" type="password" autoComplete="off" className={field} required />
            </label>
          )}
          {(formError || errorParam && !isRegistering) && (
            <p role="alert" className="text-sm text-red-700">{formError ?? "Sign-in failed. Check your details and try again."}</p>
          )}
          <div className="space-y-2 pt-1">
            <button type="submit" disabled={Boolean(pending)}
              className={`${button} bg-zinc-900 text-white hover:bg-zinc-800`}>
              {pending === primaryAction ? "Working…" :
                isRegistering ? "Add passkey" : usePasskey ? "Sign in with passkey" : "Sign in"}
            </button>
            {!isRegistering && mode === "enrol" && (
              <button type="submit" value={preferPasskey ? "password" : "passkey"} disabled={Boolean(pending)}
                className={`${button} border border-zinc-300 hover:bg-zinc-50`}>
                {pending && (preferPasskey ? pending === "password" : pending === "login") ? "Working…" :
                  preferPasskey ? "Sign in with password" : "Sign in with passkey"}
              </button>
            )}
          </div>
        </form>
        {mode !== "off" && (
          <button type="button" disabled={Boolean(pending)} onClick={() => showRegistration(!isRegistering)}
            className="mt-3 min-h-11 rounded text-sm font-medium text-zinc-600 underline underline-offset-4 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4">
            {isRegistering ? "Back to sign in" : "Set up a passkey"}
          </button>
        )}
      </section>
    </main>
  );
}
