const productionOrigin = "https://roccandy.com.au";
const stagingDatabase = "https://ybnagxceahtpvjzndbrd.supabase.co";

export function adminPasskeyOrigin() {
  if (process.env.VERCEL_ENV !== "preview") return productionOrigin;
  const origin = process.env.ADMIN_PASSKEY_PREVIEW_ORIGIN ?? "";
  if (!/^https:\/\/roccandy-git-[a-z0-9-]+-admins-projects-e4944a60\.vercel\.app$/.test(origin) ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== stagingDatabase ||
      process.env.SMTP_ENABLED !== "false") {
    throw new Error("Admin passkey preview requires the protected branch origin, staging database and disabled mail");
  }
  return origin;
}

export type PasskeyMode = "off" | "enrol" | "required";

export function passkeyMode(): PasskeyMode {
  const mode = process.env.ADMIN_PASSKEY_MODE ?? "off";
  if (mode === "off") return mode;
  if (mode === "enrol" || mode === "required") {
    adminPasskeyOrigin();
    return mode;
  }
  throw new Error("Invalid admin passkey configuration");
}
