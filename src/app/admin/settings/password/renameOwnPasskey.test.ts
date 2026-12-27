import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), from: vi.fn(), update: vi.fn(), eq: vi.fn(), select: vi.fn(), maybeSingle: vi.fn() }));
vi.mock("@/lib/adminAuth", () => ({ requireAdminSession: mocks.session }));
vi.mock("@/lib/passkeyMode", () => ({ passkeyMode: () => "enrol" }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdminClient: { from: mocks.from } }));
vi.mock("@/lib/adminActivity", () => ({}));
import { renameOwnPasskey } from "./actions";

beforeEach(() => {
  mocks.session.mockResolvedValue({ user: { id: "current-user" } });
  const chain = { eq: mocks.eq, select: mocks.select, maybeSingle: mocks.maybeSingle };
  mocks.from.mockReturnValue({ update: mocks.update });
  mocks.update.mockReturnValue(chain);
  mocks.eq.mockReturnValue(chain);
  mocks.select.mockReturnValue(chain);
  mocks.maybeSingle.mockResolvedValue({ data: { credential_id: "key" } });
});
it("only renames a credential belonging to the signed-in user", async () => {
  const form = new FormData();
  form.set("credential_id", "key");
  form.set("device_name", "  Laptop  ");
  form.set("id", "other-user");
  await expect(renameOwnPasskey(form)).rejects.toThrow("NEXT_REDIRECT");
  expect(mocks.update).toHaveBeenCalledWith({ device_name: "Laptop" });
  expect(mocks.eq.mock.calls).toEqual([["user_id", "current-user"], ["credential_id", "key"]]);
});
