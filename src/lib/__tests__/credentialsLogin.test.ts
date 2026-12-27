import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/adminUsers", () => ({
  getRolePermissions: () => ({ canWrite: false, canManageUsers: false, canWriteSeo: false }),
  recordAdminLogin: vi.fn(),
  hasAnyAdminUsers: async () => true,
  verifyAdminUserPassword: vi.fn(),
}));
import { verifyAdminUserPassword } from "@/lib/adminUsers";
import { authOptions } from "@/lib/auth";

describe("credentials login", () => {
  it("uses the credentials provider without invoking email sign-in", async () => {
    const provider = authOptions.providers[0];
    expect(provider.type).toBe("credentials");
    if (provider.type !== "credentials") throw Error("Missing credentials provider");
    const authorize = provider.options.authorize!;
    const credentials = { email: "staff@example.test", password: "fixture" };
    const request = { headers: {} };
    vi.mocked(verifyAdminUserPassword).mockResolvedValueOnce(null);
    expect(await authorize(credentials, request)).toBeNull();
    vi.mocked(verifyAdminUserPassword).mockResolvedValueOnce({
      id: "fixture", email: credentials.email, display_name: null, birthday: null,
      role: "viewer", is_active: true, password_hash: "unused",
    });
    expect(await authorize(credentials, request)).toMatchObject({ id: "fixture", role: "viewer", canWrite: false });
  });
});
