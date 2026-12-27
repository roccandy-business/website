import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JWT } from "next-auth/jwt";

const fixture = vi.hoisted(() => ({
  id: "fixture", email: "staff@example.test", display_name: "Staff",
  role: "viewer" as const, is_active: true, auth_version: "v1",
}));
const mocks = vi.hoisted(() => ({
  verify: vi.fn(), active: vi.fn(), record: vi.fn(), begin: vi.fn(), finish: vi.fn(),
}));
vi.mock("@/lib/adminUsers", () => ({
  getRolePermissions: () => ({ canWrite: false, canManageUsers: false, canWriteSeo: false }),
  hasAnyAdminUsers: async () => true,
  verifyAdminUserPassword: async (_email: string, password: string) => password === "fixture" ? fixture : null,
  recordAdminLogin: mocks.record,
}));
vi.mock("@/lib/adminPasskeys", () => ({
  adminOrigin: "https://roccandy.com.au", verifyLogin: mocks.verify, currentAdmin: mocks.active,
  beginPasskey: mocks.begin, finishRegistration: mocks.finish,
}));
import { authOptions } from "@/lib/auth";
import { POST } from "@/app/api/auth/passkeys/route";

const credentials = { email: fixture.email, password: "fixture" };
function authorize(assertion = "") {
  const provider = authOptions.providers[0];
  if (provider.type !== "credentials") throw Error("Missing credentials provider");
  return provider.options.authorize!({ ...credentials, assertion }, { headers: {} });
}
const sessionToken = {
  id: fixture.id, role: fixture.role, email: fixture.email,
  authVersion: "v1", signedInAt: Date.now(), passkeyId: "key",
};
const check = (token: JWT) => authOptions.callbacks!.jwt!({ token } as Parameters<NonNullable<NonNullable<typeof authOptions.callbacks>["jwt"]>>[0]);
function request(origin: string, action: string, password = "fixture") {
  return new Request("https://roccandy.com.au/api/auth/passkeys", {
    method: "POST", headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify({ ...credentials, password, action, invite: "invite" }),
  });
}

describe("passkey rollout", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_PASSKEY_MODE", "required");
    mocks.active.mockResolvedValue(fixture);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("keeps password login available during enrolment only and disables registration in off mode", async () => {
    vi.stubEnv("ADMIN_PASSKEY_MODE", "off");
    expect((await POST(request("https://roccandy.com.au", "register"))).status).toBe(403);
    vi.stubEnv("ADMIN_PASSKEY_MODE", "enrol");
    expect(await authorize()).toMatchObject({ id: "fixture" });
    mocks.verify.mockResolvedValue(null);
    expect(await authorize("invalid")).toBeNull();
  });
  it("requires a verified assertion before recording a successful login", async () => {
    expect(await authorize()).toBeNull();
    mocks.verify.mockResolvedValueOnce(null);
    expect(await authorize("invalid")).toBeNull();
    expect(mocks.record).not.toHaveBeenCalled();
    mocks.verify.mockResolvedValueOnce("backup-key");
    expect(await authorize("assertion")).toMatchObject({ passkeyId: "backup-key", authVersion: "v1" });
    expect(mocks.record).toHaveBeenCalledOnce();
  });
  it("invalidates old, revoked, expired and password-only sessions", async () => {
    for (const fields of [{ authVersion: undefined }, { passkeyId: undefined },
      { signedInAt: Date.now() - 43_200_000 }, { isBootstrap: true }]) {
      await expect(check({ ...sessionToken, ...fields })).rejects.toThrow();
    }
    mocks.active.mockResolvedValueOnce(null);
    await expect(check({ ...sessionToken })).rejects.toThrow();
    await expect(check({ ...sessionToken, canWrite: true })).resolves.toMatchObject({ canWrite: false });
    expect(mocks.active).toHaveBeenCalledWith("fixture", "v1", "key");
  });
  it("requires the configured site origin and fresh password for enrolment", async () => {
    expect((await POST(request("https://example.test", "register"))).status).toBe(403);
    expect((await POST(request("https://roccandy.com.au", "register", "wrong"))).status).toBe(403);
    expect(mocks.begin).not.toHaveBeenCalled();
    mocks.begin.mockResolvedValue({ challenge: "test" });
    const result = await POST(request("https://roccandy.com.au", "register"));
    expect(result.status).toBe(200);
    expect(result.headers.get("Cache-Control")).toContain("no-store");
    expect(mocks.begin).toHaveBeenCalledWith(fixture, "register", "invite");
  });
});
