import { vi, it, expect, afterEach } from "vitest";
import { resolveRole, identityFetch } from "../../app/server/identity";
const { getUser, single, rpc } = vi.hoisted(() => ({
  rpc: vi.fn(),
  getUser: vi.fn(),
  single: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: { getUser },
    rpc,
  }),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
it("retries a disconnected identity read once without replaying writes or denials", async () => {
  const send = vi
    .fn()
    .mockRejectedValueOnce(new TypeError())
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockRejectedValue(new TypeError());
  vi.stubGlobal("fetch", send);
  expect(
    (await identityFetch("https://example.test/auth/v1/user")).status,
  ).toBe(401);
  expect(send).toHaveBeenCalledTimes(2);
  await expect(
    identityFetch("https://example.test/rest/v1/rpc/il_save", {
      method: "POST",
      body: "{}",
    }),
  ).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(3);
  await expect(
    identityFetch("https://example.test/rest/v1/rpc/il_session_identity", {
      method: "POST",
      body: "{}",
    }),
  ).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(5);
});
const sessionId = "0e911c01-e79d-4fb8-85ff-04e391007577";
async function check(
  token = "header." +
    Buffer.from(JSON.stringify({ session_id: sessionId })).toString(
      "base64url",
    ) +
    ".signature",
) {
  rpc.mockReturnValue({ single });
  vi.stubEnv(
    "NEXT_PUBLIC_SUPABASE_URL",
    "https://ioeakvlajwsouwtdbcoh.supabase.co",
  );
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
  const result = await resolveRole(
    new Request("http://localhost", {
      headers: { Authorization: "Bearer " + token },
    }),
  );
  return result instanceof Response ? result.status : 200;
}
it.each([
  [0, 503],
  [503, 503],
  [429, 503],
  [401, 401],
])(
  "distinguishes Auth status %i from access denial",
  async (status, expected) => {
    getUser.mockResolvedValue({ error: { status } });
    expect(await check()).toBe(expected);
  },
);
it.each([
  [0, 503],
  [500, 503],
  [406, 403],
])(
  "denies profile lookup failure %i without treating outages as deactivation",
  async (status, expected) => {
    getUser.mockResolvedValue({ data: { user: { id: "test" } } });
    single.mockResolvedValue({ status, error: {} });
    expect(await check()).toBe(expected);
  },
);
it("requires a verified session claim and binds it to the Auth user", async () => {
  getUser.mockResolvedValue({ data: { user: { id: "subject" } } });
  expect(await check("missing")).toBe(401);
  expect(await check("x.e30.x")).toBe(401);
  expect(rpc).not.toHaveBeenCalled();
  single.mockResolvedValue({
    data: {
      user_id: 7,
      user_role: "faculty",
      account_status: "active",
      must_change_password: false,
      is_coordinator: false,
    },
  });
  expect(await check()).toBe(200);
  expect(rpc).toHaveBeenCalledWith("il_session_identity", {
    subject_id: "subject",
    session_id: sessionId,
  });
});
it("does not authorize inactive accounts or stale credentials", async () => {
  getUser.mockResolvedValue({ data: { user: { id: "subject" } } });
  for (const data of [
    null,
    {
      user_id: 1,
      user_role: "student",
      account_status: "inactive",
      must_change_password: false,
      is_coordinator: false,
    },
    {
      user_id: 1,
      user_role: "student",
      account_status: "active",
      must_change_password: true,
      is_coordinator: false,
    },
  ]) {
    single.mockResolvedValue({ data });
    expect(await check()).toBe(403);
  }
});
