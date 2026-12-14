import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { POST, GET } from "../../app/api/coordinator/faculty-write/route";
const { rpc, resolveRole } = vi.hoisted(() => ({
  rpc: vi.fn(),
  resolveRole: vi.fn(),
}));
vi.mock("../../app/server/identity", () => ({ resolveRole }));
const command = {
  type: "faculty.save",
  facultyNumber: "F3",
  firstName: "Test",
  lastName: "Adviser",
  email: "TEST@example.test",
  departmentCode: "CS",
  status: "pending",
};
const requestId = "7cd43b52-39a1-4802-8cc0-a4b8463ad173";
const request = (body: object = { command, requestId }) =>
  new Request("https://example.test", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
beforeEach(() => {
  vi.stubEnv("INTERNLINK_FACULTY_WRITES", "enabled");
  resolveRole.mockResolvedValue({
    role: "Coordinator",
    userId: 5,
    admin: { rpc },
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
it("blocks unconfigured writes and non-coordinators", async () => {
  vi.stubEnv("INTERNLINK_FACULTY_WRITES", "");
  expect((await POST(request())).status).toBe(503);
  resolveRole.mockResolvedValue({ role: "Faculty Adviser" });
  expect((await POST(request())).status).toBe(403);
  expect((await GET(request())).status).toBe(403);
  expect(rpc).not.toHaveBeenCalled();
});
it("rejects actor overrides, invalid revisions and edits without an original version", async () => {
  for (const body of [
    { requestId, command, actor_id: 4 },
    { requestId, command: { ...command, id: "F3" } },
    {
      requestId,
      command: {
        type: "faculty.assign-section",
        facultyNumber: "F1",
        program: "CS",
        year: 1,
        section: "A",
        revision: "stale",
      },
    },
  ])
    expect((await POST(request(body))).status).toBe(422);
  expect(rpc).not.toHaveBeenCalled();
});
it("binds writes to the coordinator and normalizes email", async () => {
  rpc.mockResolvedValue({ data: true });
  expect((await POST(request())).status).toBe(200);
  expect(rpc).toHaveBeenCalledWith("il_faculty_write", {
    actor_id: 5,
    request_id: requestId,
    payload: { ...command, email: "test@example.test" },
  });
});
it("fails closed on a partial section list and database errors", async () => {
  rpc
    .mockResolvedValueOnce({ data: [], count: 1 })
    .mockResolvedValueOnce({ error: { code: "IL001" } })
    .mockResolvedValueOnce({ data: null });
  expect((await GET(request())).status).toBe(503);
  expect((await POST(request())).status).toBe(409);
  expect((await POST(request())).status).toBe(503);
});
