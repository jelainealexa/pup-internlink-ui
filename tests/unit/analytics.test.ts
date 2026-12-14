import { afterEach, expect, it, vi } from "vitest";
import { GET } from "../../app/api/analytics/route";
import {
  projectReport,
  reportSchema,
  type Report,
} from "../../app/lib/analytics";
import { reportCsv } from "../../app/lib/reportCsv";
const { resolveRole } = vi.hoisted(() => ({ resolveRole: vi.fn() }));
vi.mock("../../app/server/identity", () => ({ resolveRole }));
const rpc = vi.fn();
const as = (role: string) =>
  resolveRole.mockResolvedValue({ role, userId: 77, admin: { rpc } });
const get = (q = "") => GET(new Request("http://localhost/api/analytics" + q));
afterEach(() => {
  vi.resetAllMocks();
});
const sample: Report = {
  category: "Evaluations",
  generatedAt: "2026-12-14T12:20:10+08:00",
  rows: [
    [
      1,
      "2099-00001-MN-0",
      "Learner",
      3,
      "Partner",
      "2026-09-01",
      "adviser",
      "submitted",
      90,
      '=1,"A"',
      "2026-12-01",
      "active",
    ],
    [
      1,
      "2099-00001-MN-0",
      "Learner",
      3,
      "Partner",
      "2026-09-01",
      "company",
      "pending",
      null,
      null,
      null,
      "active",
    ],
    [
      2,
      "2099-00002-MN-0",
      "Another",
      8,
      "Partner",
      "2025-02-01",
      "company",
      "submitted",
      80,
      "Good",
      "2025-03-01",
      "completed",
    ],
  ],
};
it("restricts full reports and rejects scope overrides", async () => {
  for (const role of [
    "Student",
    "Company Supervisor",
    "Intern Supervisor",
    "Faculty Adviser",
  ]) {
    as(role);
    expect((await get("?category=Students")).status).toBe(403);
  }
  as("Coordinator");
  for (const q of [
    "?actor_id=5",
    "?category=Students&category=Progress",
    "?category=unknown",
  ])
    expect((await get(q)).status).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
});
it("binds dashboard scope to the session and disables caching", async () => {
  as("Student");
  rpc.mockResolvedValueOnce({
    data: { active: 1, completed: 0, approved: 2, rendered: 4, remaining: 5 },
  });
  const res = await get();
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect(rpc).toHaveBeenCalledWith("il_dashboard", { actor_id: 77 });
});
it("returns company figures and agreement dates from the dashboard query", async () => {
  as("Company Supervisor");
  const data = {
    active: 2,
    completed: 3,
    received: 10,
    accepted: 5,
    rejected: 5,
    slots: 22,
    totalJobs: 9,
    agreement: {
      company: "Hiraya",
      active: true,
      end: "2027-12-14",
      days: 365,
    },
  };
  rpc.mockResolvedValueOnce({ data });
  expect(await (await get()).json()).toEqual(data);
});
it("refuses malformed snapshots and mismatched report categories", async () => {
  as("Coordinator");
  rpc
    .mockResolvedValueOnce({ data: sample })
    .mockResolvedValueOnce({ data: { ...sample, rows: [[1]] } })
    .mockResolvedValueOnce({ data: sample });
  expect((await get("?category=Students")).status).toBe(503);
  expect((await get("?category=Evaluations")).status).toBe(503);
  expect(await (await get("?category=Evaluations")).json()).toEqual(sample);
  expect(rpc).toHaveBeenCalledWith("il_report", {
    actor_id: 77,
    category: "Evaluations",
  });
});
it("filters by company identity and placement start year, omits missing scores and protects CSV cells", () => {
  const all = projectReport(reportSchema.parse(sample));
  expect(all.totals["Mean score"]).toBe(85);
  const view = projectReport(sample, "2026", "3", "submitted");
  expect(view.rows).toHaveLength(1);
  expect(view.totals["Mean score"]).toBe(90);
  expect(view.companies).toHaveLength(2);
  expect(reportCsv(view)).toContain('"\'=1,""A"""');
  expect(reportCsv(view)).not.toContain("Another");
  expect(
    projectReport(sample, "", "3", "pending").totals["Mean score"],
  ).toBeUndefined();
});
it("distinguishes active and available postings", () => {
  const view = projectReport({
    ...sample,
    category: "Opportunities",
    rows: [
      [
        1,
        8,
        "Partner",
        "QA",
        "filled",
        "2026-01-01",
        null,
        1,
        1,
        0,
        "No",
        "active",
      ],
      [
        2,
        8,
        "Partner",
        "Design",
        "active",
        "2026-01-01",
        null,
        1,
        0,
        1,
        "Yes",
        "active",
      ],
    ],
  });
  expect(view.totals).toEqual({
    Records: 2,
    "Active postings": 2,
    "Available postings": 1,
  });
});
