import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "../../app/api/completion/route";
const { resolveRole } = vi.hoisted(() => ({ resolveRole: vi.fn() }));
vi.mock("../../app/server/identity", () => ({ resolveRole }));
const rpc = vi.fn();
const role = (name: string) =>
  resolveRole.mockResolvedValue({ userId: 77, role: name, admin: { rpc } });
const endpoint = "http://localhost/api/completion";
const request = (data: object) =>
  new Request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
const requestId = "0e911c01-e79d-4fb8-85ff-04e391007577";
const base = { placement: 7, requestId };
const record = {
  id: 7,
  student: "Example Student",
  title: "Test internship",
  company: "Sample Partner",
  adviser: "Faculty Example",
  supervisor: "Intern Supervisor",
  status: "active",
  start: "2026-11-01",
  completed: null,
  required: 400,
  approved: 400,
  locked: false,
  pending: 0,
  open: false,
  captured: true,
  missing: 0,
  company_done: true,
  adviser_done: true,
  certificate: null,
  results: [],
  version: "a".repeat(64),
};
const command = { ...base, version: record.version };
const evaluate = {
  ...command,
  type: "evaluate",
  date: "2026-12-14",
  score: 95,
  comments: "Strong performance",
};
const cert = {
  ...command,
  type: "certificate",
  date: evaluate.date,
  number: "DEMO-1",
};
beforeEach(() => {
  role("Faculty Adviser");
  vi.stubEnv("INTERNLINK_STUDENT_MODE", "synthetic");
  vi.stubEnv("INTERNLINK_PARTNER_MODE", "synthetic");
  rpc.mockResolvedValue({ data: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
it("accepts integer scores only and derives the evaluator identity from the session", async () => {
  for (const extra of [
    { score: 0 },
    { score: 101 },
    { score: 1.5 },
    { score: "INC" },
    { comments: " " },
    { date: "2026-02-29" },
    { actor_id: 9 },
    { supervisor_id: 2 },
    { kind: "company" },
  ])
    expect((await POST(request({ ...evaluate, ...extra }))).status).toBe(422);
  expect(rpc).not.toHaveBeenCalled();
  expect((await POST(request(evaluate))).status).toBe(200);
  expect(rpc).toHaveBeenCalledWith("il_write_completion", {
    actor_id: 77,
    request_id: requestId,
    command: {
      placement: 7,
      version: record.version,
      type: "evaluate",
      date: evaluate.date,
      score: 95,
      comments: evaluate.comments,
    },
  });
});
it("keeps hour approval, final confirmation and certificate recording separate", async () => {
  const actions = [
    evaluate,
    { ...command, type: "approve" },
    { ...command, type: "complete" },
    cert,
  ];
  for (const [name, allowed] of Object.entries({
    "Intern Supervisor": [0, 1],
    "Faculty Adviser": [0, 2],
    Coordinator: [3],
    Student: [] as number[],
    "Company Supervisor": [] as number[],
  })) {
    role(name);
    for (const [i, action] of actions.entries())
      expect((await POST(request(action))).status).toBe(
        allowed.includes(i) ? 200 : 403,
      );
  }
});
it("does not expose unreleased scores to students or peer evaluations to supervisors", async () => {
  const get = () => GET(new Request(endpoint));
  const data = {
    today: evaluate.date,
    placements: [
      {
        ...record,
        results: [
          {
            score: 95,
            date: evaluate.date,
            comments: "Academic",
            kind: "adviser",
          },
        ],
      },
    ],
  };
  rpc.mockResolvedValue({ data });
  role("Student");
  expect((await get()).status).toBe(503);
  role("Intern Supervisor");
  expect((await get()).status).toBe(503);
  role("Company Supervisor");
  expect((await get()).status).toBe(403);
  role("Student");
  data.placements[0].status = "completed";
  const res = await get();
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect((await res.json()).enabled).toBe(false);
});
it("keeps validation and concurrency failures visible", async () => {
  for (const [code, status] of [
    ["42501", 403],
    ["40001", 409],
    ["23505", 409],
    ["23514", 422],
    ["other", 503],
  ]) {
    rpc.mockResolvedValueOnce({ error: { code } });
    expect((await POST(request(evaluate))).status).toBe(status);
  }
  vi.stubEnv("INTERNLINK_STUDENT_MODE", "");
  expect((await POST(request(evaluate))).status).toBe(503);
});
it("requires explicit certificate metadata", async () => {
  role("Coordinator");
  for (const extra of [
    { number: " " },
    { date: "invalid" },
    { number: "a".repeat(101) },
    { issue: true },
  ])
    expect((await POST(request({ ...cert, ...extra }))).status).toBe(422);
  expect(rpc).not.toHaveBeenCalled();
});
