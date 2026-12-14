import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { GET, POST } from "../../app/api/account/route";
const { resolveRole } = vi.hoisted(() => ({ resolveRole: vi.fn() }));
vi.mock("../../app/server/identity", () => ({ resolveRole }));
const rpc = vi.fn();
const user = { role: "Student", userId: 77, admin: { rpc } };
const url = "http://localhost/api/account";
const read = () => GET(new Request(url));
const requestId = "0e911c01-e79d-4fb8-85ff-04e391007577";
const command = {
  first: "Synthetic",
  last: "Student",
  version: "a".repeat(64),
  preferences: {
    documents: true,
    progress: false,
    evaluations: true,
    partnerships: true,
    applications: false,
  },
};
const post = (extra: object = {}) =>
  POST(
    new Request(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...command, requestId, ...extra }),
    }),
  );
beforeEach(() => {
  vi.stubEnv("INTERNLINK_STUDENT_MODE", "synthetic");
  resolveRole.mockResolvedValue(user);
  rpc.mockResolvedValue({ data: true });
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});
it("only saves names and known reminder preferences for the authenticated account", async () => {
  for (const extra of [
    { role: "Coordinator" },
    { email: "other@example.test" },
    { actor_id: 1 },
    { password: "fake" },
    { first: " " },
    { last: "x".repeat(101) },
    { version: "bad" },
    { preferences: { ...command.preferences, progress: "true" } },
  ])
    expect((await post(extra)).status).toBe(422);
  expect(rpc).not.toHaveBeenCalled();
  expect((await post()).status).toBe(200);
  expect(rpc).toHaveBeenCalledWith("il_save_account", {
    actor_id: 77,
    request_id: requestId,
    command,
  });
});
it("rejects account overrides and disabled writes", async () => {
  expect((await GET(new Request(url + "?id=1"))).status).toBe(400);
  vi.stubEnv("INTERNLINK_STUDENT_MODE", "");
  expect((await post()).status).toBe(403);
  expect(rpc).not.toHaveBeenCalled();
});
it("distinguishes stale saves and access revocation", async () => {
  for (const [code, status] of [
    ["40001", 409],
    ["23505", 409],
    ["23514", 422],
    ["42501", 403],
    ["unknown", 503],
  ]) {
    rpc.mockResolvedValueOnce({ error: { code } });
    expect((await post()).status).toBe(status);
  }
});
it("excludes private responses from cache and rejects unexpected supervisor data", async () => {
  const data = {
    ...command,
    email: "learner@example.test",
    alerts: { progress: 1 },
    assignments: [],
  };
  rpc.mockResolvedValueOnce({ data });
  const response = await read();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  rpc.mockResolvedValueOnce({
    data: {
      ...data,
      assignments: [
        {
          id: 1,
          title: "Internship",
          company: "Partner",
          status: "active",
          slots: 1,
          available: true,
          deadline: null,
        },
      ],
    },
  });
  expect((await read()).status).toBe(503);
});
