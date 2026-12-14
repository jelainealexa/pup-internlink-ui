import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "../../app/api/attendance/route";
import { workedMinutes } from "../../app/lib/attendanceData";
const { resolveRole } = vi.hoisted(() => ({ resolveRole: vi.fn() }));
vi.mock("../../app/server/identity", () => ({ resolveRole }));
const rpc = vi.fn();
const role = (name: string) =>
  resolveRole.mockResolvedValue({ userId: 77, role: name, admin: { rpc } });
const endpoint = "http://localhost/api/attendance";
const request = (data: object) =>
  new Request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
const requestId = "0e911c01-e79d-4fb8-85ff-04e391007577";
const base = { placement: 7, requestId };
const log = {
  ...base,
  type: "log",
  date: "2026-12-10",
  start: "08:00",
  finish: "16:15",
  pause: 60,
  activity: "Synthetic tasks",
};
const review = {
  ...base,
  type: "review",
  id: 11,
  decision: "approved",
  remarks: "Verified",
  version: "a".repeat(64),
};
beforeEach(() => {
  role("Student");
  vi.stubEnv("INTERNLINK_STUDENT_MODE", "synthetic");
  vi.stubEnv("INTERNLINK_PARTNER_MODE", "synthetic");
  rpc.mockResolvedValue({ data: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
it("computes net minutes and never trusts client totals or an actor override", async () => {
  expect(workedMinutes(log.start, log.finish, 60)).toBe(435);
  for (const extra of [
    { hours: 2 },
    { actor_id: 1 },
    { pause: 495 },
    { pause: -1 },
    { finish: "22:00" },
    { finish: "07:00" },
    { activity: " " },
    { date: "2026-02-30" },
    { start: "24:00" },
  ]) {
    expect((await POST(request({ ...log, ...extra }))).status).toBe(422);
  }
  expect(rpc).not.toHaveBeenCalled();
  expect((await POST(request(log))).status).toBe(200);
  expect(rpc).toHaveBeenCalledWith("il_write_attendance", {
    actor_id: 77,
    request_id: requestId,
    command: {
      type: "log",
      placement: 7,
      date: log.date,
      start: log.start,
      finish: log.finish,
      pause: 60,
      activity: log.activity,
    },
  });
});
it("binds clock-out and cancellation to the original shift", async () => {
  expect((await POST(request({ ...base, type: "in" }))).status).toBe(200);
  expect(
    (
      await POST(
        request({ ...base, type: "out", pause: 0, activity: "File checks" }),
      )
    ).status,
  ).toBe(422);
  expect(
    (
      await POST(
        request({
          ...base,
          type: "out",
          revision: requestId,
          pause: 0,
          activity: "File checks",
        }),
      )
    ).status,
  ).toBe(200);
  expect(
    (await POST(request({ ...base, type: "cancel", revision: requestId })))
      .status,
  ).toBe(200);
});
it("requires supervisor remarks and blocks role escalation", async () => {
  expect((await POST(request(review))).status).toBe(403);
  role("Faculty Adviser");
  expect((await POST(request(review))).status).toBe(403);
  role("Company Supervisor");
  expect((await GET(new Request(endpoint))).status).toBe(403);
  role("Intern Supervisor");
  expect((await POST(request(log))).status).toBe(403);
  expect((await POST(request({ ...review, remarks: " " }))).status).toBe(422);
  expect(rpc).not.toHaveBeenCalled();
  expect((await POST(request(review))).status).toBe(200);
});
it("preserves duplicate, stale, forbidden and unavailable responses", async () => {
  for (const [code, status] of [
    ["23505", 409],
    ["40001", 409],
    ["42501", 403],
    ["IL003", 409],
    ["23514", 422],
    ["other", 503],
  ] as const) {
    rpc.mockResolvedValueOnce({ error: { code } });
    expect((await POST(request(log))).status).toBe(status);
  }
  vi.stubEnv("INTERNLINK_STUDENT_MODE", "");
  expect((await POST(request(log))).status).toBe(503);
});
it("rejects inconsistent attendance and allows read-only monitoring without cache", async () => {
  role("Coordinator");
  rpc
    .mockResolvedValueOnce({
      data: { today: "2026-12-14", placements: [], records: [{ id: 1 }] },
    })
    .mockResolvedValueOnce({
      data: { today: "2026-12-14", placements: [], records: [] },
    });
  expect((await GET(new Request(endpoint))).status).toBe(503);
  const res = await GET(new Request(endpoint + "?actor_id=1"));
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect((await res.json()).enabled).toBe(false);
  expect(rpc).toHaveBeenCalledWith("il_attendance", { actor_id: 77 });
});
