import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), users: vi.fn(), redirect: vi.fn(), from: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/adminAuth", () => ({ requireAdminSession: mocks.session }));
vi.mock("@/lib/adminUsers", () => ({ listAdminUsers: mocks.users }));
vi.mock("@/lib/passkeyMode", () => ({ passkeyMode: () => "enrol" }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdminClient: { from: mocks.from } }));
vi.mock("./AdminUsersView", () => ({ AdminUsersView: () => null }));
import AdminUsersPage from "./page";

beforeEach(() => {
  mocks.session.mockResolvedValue({ user: { id: "self", canManageUsers: true } });
  mocks.users.mockResolvedValue([{ id: "self" }, { id: "other" }]);
  mocks.redirect.mockImplementation((path: string) => { throw new Error(`redirect:${path}`); });
});

it("opens the same page for an administrator's own account", async () => {
  await expect(AdminUsersPage({ searchParams: Promise.resolve({ user: "self", updated: "1" }) }))
    .rejects.toThrow("redirect:/admin/settings/password?updated=1");
  expect(mocks.from).not.toHaveBeenCalled();
});

it("does not let a user without management permission open the directory", async () => {
  mocks.session.mockResolvedValue({ user: { id: "self", canManageUsers: false } });
  await expect(AdminUsersPage({})).rejects.toThrow("redirect:/admin");
  expect(mocks.users).not.toHaveBeenCalled();
});
