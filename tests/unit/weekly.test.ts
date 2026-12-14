import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "../../app/api/weekly/route";
const { resolveRole } = vi.hoisted(() => ({ resolveRole: vi.fn() }));
vi.mock("../../app/server/identity", () => ({ resolveRole }));
const rpc = vi.fn();
const role = (name: string) =>
  resolveRole.mockResolvedValue({ userId: 77, role: name, admin: { rpc } });
const endpoint = "http://localhost/api/weekly";
const request = (data: object) =>
  new Request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
const requestId = "0e911c01-e79d-4fb8-85ff-04e391007577";
const base = { placement: 7, requestId };
const submit = {
  ...base,
  type: "submit",
  week: "2026-12-14",
  text: "Completed work",
  version: "a".repeat(64),
};
const review = { ...submit, type: "review", decision: "approved" };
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

it("requires Monday and rejects supplied totals and identities", async () => {
  for (const extra of [
    { week: "2026-12-15" },
    { hours: 4 },
    { actor_id: 1 },
    { text: "  " },
    { decision: "approved" },
  ])
    expect((await POST(request({ ...submit, ...extra }))).status).toBe(422);
  expect(rpc).not.toHaveBeenCalled();
  expect((await POST(request(submit))).status).toBe(200);
  expect(rpc).toHaveBeenCalledWith("il_write_weekly", {
    actor_id: 77,
    request_id: requestId,
    command: {
      placement: 7,
      type: "submit",
      week: submit.week,
      text: submit.text,
      version: submit.version,
    },
  });
});
it("keeps faculty comments separate from supervisor decisions", async () => {
  const remark = { ...submit, type: "remark" };
  role("Faculty Adviser");
  expect((await POST(request(review))).status).toBe(403);
  expect((await POST(request(remark))).status).toBe(200);
  role("Intern Supervisor");
  expect((await POST(request(remark))).status).toBe(403);
  expect((await POST(request(review))).status).toBe(200);
  role("Company Supervisor");
  expect((await GET(new Request(endpoint))).status).toBe(403);
  role("Coordinator");
  expect((await POST(request(remark))).status).toBe(403);
});
it("returns conflicts and honors the synthetic write gate", async () => {
  rpc.mockResolvedValueOnce({ error: { code: "40001" } });
  expect((await POST(request(submit))).status).toBe(409);
  vi.stubEnv("INTERNLINK_STUDENT_MODE", "");
  expect((await POST(request(submit))).status).toBe(503);
});
it("fails closed on malformed records and disables coordinator edits", async () => {
  role("Coordinator");
  rpc
    .mockResolvedValueOnce({ data: { today: submit.week, weeks: [{}] } })
    .mockResolvedValueOnce({ data: { today: submit.week, weeks: [] } });
  expect((await GET(new Request(endpoint))).status).toBe(503);
  const res = await GET(new Request(endpoint));
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect((await res.json()).enabled).toBe(false);
});
