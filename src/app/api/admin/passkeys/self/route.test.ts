import { beforeEach, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  session: vi.fn(), password: vi.fn(), begin: vi.fn(), finish: vi.fn(), verify: vi.fn(), upsert: vi.fn(),
}));
vi.mock("next-auth", () => ({ getServerSession: m.session }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/adminUsers", () => ({ verifyAdminUserPassword: m.password }));
vi.mock("@/lib/adminPasskeys", () => ({ beginPasskey: m.begin, finishRegistration: m.finish, verifyLogin: m.verify }));
vi.mock("@/lib/passkeyMode", () => ({ passkeyMode: () => "enrol", adminPasskeyOrigin: () => "https://example.test" }));
vi.mock("@/lib/rateLimit", () => ({ getClientIp: () => "fixture", rateLimit: () => ({ ok: true }) }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdminClient: { from: () => ({ upsert: m.upsert }) } }));
import { POST } from "./route";

const user = { id: "staff", email: "staff@example.test", is_active: true, auth_version: "version" };
function request(action: string, extra: object = {}, origin = "https://example.test") {
  return new Request("https://example.test/api/admin/passkeys/self", {
    method: "POST", headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ action, password: "fixture", ...extra }),
  });
}
beforeEach(() => {
  m.session.mockResolvedValue({ user: { id: user.id, email: user.email } });
  m.password.mockResolvedValue(user);
  m.upsert.mockResolvedValue({ error: null });
});

it("requires the matching signed-in account, password and origin", async () => {
  expect((await POST(request("register", {}, "https://attacker.test"))).status).toBe(403);
  m.session.mockResolvedValueOnce(null);
  expect((await POST(request("register"))).status).toBe(403);
  m.password.mockResolvedValueOnce({ ...user, id: "other" });
  expect((await POST(request("register"))).status).toBe(403);
  expect(m.upsert).not.toHaveBeenCalled();
});

it("starts registration only for the signed-in account", async () => {
  m.begin.mockResolvedValue({ challenge: "fixture" });
  const result = await POST(request("register"));
  expect(result.status).toBe(200);
  expect(result.headers.get("cache-control")).toContain("no-store");
  expect(m.upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: user.id, auth_version: "version" }), expect.anything());
  expect(m.begin).toHaveBeenCalledWith(user, "register", expect.any(String));
});

it("limits a passkey test to the specified enrolled key", async () => {
  m.begin.mockResolvedValue({ challenge: "fixture", allowCredentials: [{ id: "new-key" }, { id: "other" }] });
  const result = await POST(request("test-options", { credentialId: "new-key" }));
  expect(await result.json()).toMatchObject({ allowCredentials: [{ id: "new-key" }] });
  expect((await POST(request("test", { credentialId: "new-key", response: { id: "other" } }))).status).toBe(403);
  m.verify.mockResolvedValue("new-key");
  expect((await POST(request("test", { credentialId: "new-key", response: { id: "new-key" } }))).status).toBe(200);
});
