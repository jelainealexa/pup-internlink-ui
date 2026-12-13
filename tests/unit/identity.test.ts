import { vi, it, expect, afterEach } from "vitest";
import { resolveRole } from "../../app/server/identity";
const { getUser, single } = vi.hoisted(() => ({
  getUser: vi.fn(),
  single: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: { getUser },
    from: () => ({ select: () => ({ eq: () => ({ single }) }) }),
  }),
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
async function check() {
  vi.stubEnv(
    "NEXT_PUBLIC_SUPABASE_URL",
    "https://ioeakvlajwsouwtdbcoh.supabase.co",
  );
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
  const result = await resolveRole(
    new Request("http://localhost", {
      headers: { Authorization: "Bearer test" },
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
