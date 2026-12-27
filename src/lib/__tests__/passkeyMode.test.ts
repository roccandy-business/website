import { afterEach, expect, it, vi } from "vitest";
import { adminPasskeyOrigin, passkeyMode } from "../passkeyMode";

afterEach(() => vi.unstubAllEnvs());

it("requires a branch origin and isolated services before enabling preview enrolment", () => {
  const url = "https://roccandy-git-example-admins-projects-e4944a60.vercel.app";
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("ADMIN_PASSKEY_MODE", "enrol");
  vi.stubEnv("ADMIN_PASSKEY_PREVIEW_ORIGIN", url);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://unrelated.supabase.co");
  vi.stubEnv("SMTP_ENABLED", "false");
  expect(() => passkeyMode()).toThrow();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ybnagxceahtpvjzndbrd.supabase.co");
  vi.stubEnv("SMTP_ENABLED", "true");
  expect(() => passkeyMode()).toThrow();
  vi.stubEnv("SMTP_ENABLED", "false");
  expect(passkeyMode()).toBe("enrol");
  expect(adminPasskeyOrigin()).toBe(url);
  vi.stubEnv("ADMIN_PASSKEY_PREVIEW_ORIGIN", "https://roccandy.com.au");
  expect(() => passkeyMode()).toThrow();
  vi.stubEnv("ADMIN_PASSKEY_MODE", "off");
  expect(passkeyMode()).toBe("off");
});

it("pins production regardless of preview origin configuration", () => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("ADMIN_PASSKEY_MODE", "required");
  vi.stubEnv("ADMIN_PASSKEY_PREVIEW_ORIGIN", "https://example.test");
  expect(passkeyMode()).toBe("required");
  expect(adminPasskeyOrigin()).toBe("https://roccandy.com.au");
});
