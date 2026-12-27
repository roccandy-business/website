import { beforeEach, expect, it, vi } from "vitest";
import type { RegistrationResponseJSON } from "@simplewebauthn/server";

const mock = vi.hoisted(() => ({
  rpc: vi.fn(), single: vi.fn(), eq: vi.fn(), gt: vi.fn(), upsert: vi.fn(),
  insert: vi.fn(), registration: vi.fn(), authentication: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdminClient: {
    rpc: mock.rpc,
    from: () => ({
      data: [{ credential_id: "primary" }],
      select() { return this; }, delete() { return this; }, update() { return this; },
      ...mock,
    }),
  },
}));
vi.mock("@simplewebauthn/server", async (original) => ({
  ...await original<typeof import("@simplewebauthn/server")>(),
  verifyRegistrationResponse: mock.registration,
  verifyAuthenticationResponse: mock.authentication,
}));
import { beginPasskey, finishRegistration, verifyLogin } from "../adminPasskeys";

const user = {
  id: "fixture", email: "staff@example.test", role: "viewer" as const, password_hash: "",
  display_name: null, birthday: null, auth_version: "v1", is_active: true,
};
beforeEach(() => {
  mock.eq.mockReturnThis();
  mock.gt.mockReturnThis();
  mock.upsert.mockResolvedValue({});
  mock.insert.mockResolvedValue({});
});

it("requires an invitation and excludes existing keys for backup registration", async () => {
  await expect(beginPasskey(user, "register")).rejects.toThrow();
  mock.rpc.mockResolvedValueOnce({ data: false }).mockResolvedValueOnce({ data: true });
  await expect(beginPasskey(user, "register", "expired")).rejects.toThrow();
  expect(mock.upsert).not.toHaveBeenCalled();
  const options = await beginPasskey(user, "register", "fresh");
  expect(mock.rpc).toHaveBeenLastCalledWith("consume_admin_passkey_invite",
    { p_user_id: user.id, p_version: "v1", p_code: "fresh" });
  expect(options).toMatchObject({
    authenticatorSelection: { userVerification: "required", residentKey: "required" },
    excludeCredentials: [expect.objectContaining({ id: "primary" })],
  });
  expect(mock.upsert).toHaveBeenCalledWith(expect.objectContaining({
    user_id: user.id, auth_version: "v1", purpose: "register", challenge: options.challenge,
  }), expect.anything());
});

it("consumes a scoped challenge once before saving the verified credential", async () => {
  mock.single.mockResolvedValueOnce({ data: { challenge: "nonce" } }).mockResolvedValueOnce({ data: null });
  mock.registration.mockResolvedValue({ verified: true, registrationInfo: {
    credential: { id: "backup", counter: 0, publicKey: new Uint8Array([1]) },
  } });
  const response = {} as RegistrationResponseJSON;
  await finishRegistration(user, response);
  expect(mock.eq).toHaveBeenCalledWith("auth_version", "v1");
  expect(mock.gt).toHaveBeenCalledWith("expires_at", expect.any(String));
  expect(mock.registration).toHaveBeenCalledWith(expect.objectContaining({
    expectedChallenge: "nonce", expectedOrigin: "https://roccandy.com.au",
    expectedRPID: "roccandy.com.au", requireUserVerification: true,
  }));
  await expect(finishRegistration(user, response)).rejects.toThrow();
  expect(mock.insert).toHaveBeenCalledOnce();
});

it("requires an owned key and a successful counter update", async () => {
  for (const outcome of ["missing", "stale", "success"]) {
    mock.single.mockResolvedValueOnce({ data: { challenge: "nonce" } })
      .mockResolvedValueOnce({ data: outcome === "missing" ? null :
        { credential_id: "primary", public_key: "AQ", counter: 3 } });
    if (outcome !== "missing") mock.single.mockResolvedValueOnce({
      data: outcome === "success" ? { credential_id: "primary" } : null,
    });
    mock.authentication.mockResolvedValue({ verified: true, authenticationInfo: { newCounter: 4 } });
    expect(await verifyLogin(user, JSON.stringify({ id: "primary" })))
      .toBe(outcome === "success" ? "primary" : null);
  }
  expect(mock.eq).toHaveBeenCalledWith("user_id", user.id);
  expect(mock.eq).toHaveBeenCalledWith("counter", 3);
  expect(mock.authentication).toHaveBeenCalledTimes(2);
});
