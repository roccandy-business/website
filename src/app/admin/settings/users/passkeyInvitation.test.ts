import { beforeEach, expect, it, vi } from "vitest";

const { manage, verify, from, lookup, upsert } = vi.hoisted(() => ({
  manage: vi.fn(),
  verify: vi.fn(),
  from: vi.fn(),
  lookup: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock("@/lib/adminAuth", () => ({ requireAdminManageUsersAccess: manage }));
vi.mock("@/lib/adminUsers", () => ({ verifyAdminUserPassword: verify }));
vi.mock("@/lib/passkeyMode", () => ({ passkeyMode: () => "enrol" }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdminClient: { from } }));
vi.mock("@/lib/adminActivity", () => ({}));
vi.mock("@/lib/rateLimit", () => ({ rateLimit: () => ({ ok: true }) }));

import { issuePasskeyInvitation } from "./actions";

const id = "42b09bb5-f9b2-4e79-9800-839c07458561";
const form = () => {
  const data = new FormData();
  data.set("id", id);
  data.set("password", "fixture-only");
  return data;
};

beforeEach(() => {
  manage.mockResolvedValue({ user: { id: "operator", email: "operator@example.test" } });
  verify.mockResolvedValue({ id: "operator", role: "admin" });
  const query = { select: () => query, eq: () => query, maybeSingle: lookup };
  from.mockImplementation(table => table === "admin_users" ? query : { upsert });
  lookup.mockResolvedValue({ data: { id, auth_version: "version" } });
  upsert.mockResolvedValue({ error: null });
});

it("requires a full admin session before looking up credentials", async () => {
  manage.mockRejectedValueOnce(new Error("Only full admins can manage users."));
  await expect(issuePasskeyInvitation(null, form())).rejects.toThrow("Only full admins");
  expect(verify).not.toHaveBeenCalled();
  expect(from).not.toHaveBeenCalled();
});

it("requires a fresh password for the authenticated admin", async () => {
  verify.mockResolvedValueOnce(null);
  await expect(issuePasskeyInvitation(null, form())).resolves.toHaveProperty("error");
  expect(from).not.toHaveBeenCalled();
});

it("only returns a new code once tied to the active account and version", async () => {
  const result = await issuePasskeyInvitation(null, form());
  expect(result.code).toMatch(/^[0-9a-f-]{36}$/);
  expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
    user_id: id, auth_version: "version", code: result.code, expires_at: expect.any(String),
  }), { onConflict: "user_id" });
  lookup.mockResolvedValueOnce({ data: null });
  await expect(issuePasskeyInvitation(null, form())).resolves.toHaveProperty("error");
  expect(upsert).toHaveBeenCalledTimes(1);
});
