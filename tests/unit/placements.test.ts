import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { GET, POST } from "../../app/api/placements/route";
const { resolveRole } = vi.hoisted(() => ({ resolveRole: vi.fn() }));
vi.mock("../../app/server/identity", () => ({ resolveRole }));
const rpc = vi.fn();
const actor = (role: string) => ({ userId: 21, role, admin: { rpc } });
const requestId = "0e911c01-e79d-4fb8-85ff-04e391007577";
const version = "a".repeat(64);
const command = {
  type: "create",
  id: 7,
  hours: 400,
  start: "2027-01-01",
  end: "2027-04-30",
  version,
  requestId,
};
const url = "http://localhost/api/placements";
const request = (data: object) =>
  new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
beforeEach(() => {
  resolveRole.mockResolvedValue(actor("Coordinator"));
  vi.stubEnv("INTERNLINK_PARTNER_MODE", "synthetic");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
it("prevents non-coordinators and disabled writers from creating placements", async () => {
  for (const role of [
    "Student",
    "Faculty Adviser",
    "Intern Supervisor",
    "Company Supervisor",
  ]) {
    resolveRole.mockResolvedValueOnce(actor(role));
    expect((await POST(request(command))).status).toBe(403);
  }
  vi.stubEnv("INTERNLINK_PARTNER_MODE", "");
  expect((await POST(request(command))).status).toBe(503);
  expect(rpc).not.toHaveBeenCalled();
});
it("rejects tampering, invalid ranges and hours", async () => {
  for (const extra of [
    { actor_id: 1 },
    { supervisorId: 2 },
    { adviserId: "FA" },
    { hours: 0 },
    { hours: 1.2 },
    { hours: 10001 },
    { end: "2026-12-31" },
    { version: "stale" },
  ]) {
    expect((await POST(request({ ...command, ...extra }))).status).toBe(422);
  }
  expect(rpc).not.toHaveBeenCalled();
});
it("binds the original version and actor to a retryable save", async () => {
  rpc
    .mockResolvedValueOnce({ data: 99 })
    .mockResolvedValueOnce({ error: { code: "40001" } });
  expect(await (await POST(request(command))).json()).toEqual({
    saved: true,
    id: 99,
  });
  expect(rpc).toHaveBeenCalledWith("il_write_placement", {
    actor_id: 21,
    request_id: requestId,
    command: {
      id: 7,
      type: "create",
      hours: 400,
      start: command.start,
      end: command.end,
      version,
    },
  });
  expect((await POST(request(command))).status).toBe(409);
});
it("requires a reason and updated timestamp for termination", async () => {
  const terminate = {
    type: "terminate",
    id: 7,
    version: "2026-12-14T10:00:00Z",
    reason: "   ",
    requestId,
  };
  expect((await POST(request(terminate))).status).toBe(422);
  rpc.mockResolvedValueOnce({ data: 7 });
  expect(
    (await POST(request({ ...terminate, reason: "Partner closure" }))).status,
  ).toBe(200);
});
it("does not accept a coordinator payload on a student request", async () => {
  resolveRole.mockResolvedValue(actor("Student"));
  rpc
    .mockResolvedValueOnce({
      data: { coordinator: true, candidates: [], placements: [] },
    })
    .mockResolvedValueOnce({
      data: { coordinator: false, candidates: [], placements: [] },
    });
  expect((await GET(new Request(url))).status).toBe(503);
  const res = await GET(new Request(url + "?actor_id=2"));
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect((await res.json()).enabled).toBe(false);
  expect(rpc).toHaveBeenCalledWith("il_placements", { actor_id: 21 });
});
