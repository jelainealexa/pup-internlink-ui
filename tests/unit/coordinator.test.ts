import { test, expect, vi } from "vitest";
import { preflight } from "../../app/server/preflight";
import { GET } from "../../app/api/coordinator/requirements/route";
import { resolveRole } from "../../app/server/identity";
vi.mock("../../app/server/identity", () => ({ resolveRole: vi.fn() }));
test("assignment commands and faculty records are restricted to coordinator", () => {
  for (const c of [
    {
      type: "faculty.save",
      name: "Test",
      email: "test@example.test",
      active: true,
    },
    { type: "faculty.assign", studentId: "s", adviserId: "a" },
    { type: "faculty.assign-section", section: "4-A", adviserId: "a" },
  ]) {
    expect(preflight(c, "Coordinator", "2026-12-13").status).toBe(200);
    expect(preflight(c, "Faculty Adviser", "2026-12-13").status).toBe(403);
    expect(
      preflight({ ...c, is_coordinator: true }, "Coordinator", "2026-12-13")
        .status,
    ).toBe(422);
  }
});
test("coordinator approval cannot substitute for company approval", () => {
  const c = {
    type: "opportunity.decide",
    stage: "Coordinator",
    id: "4",
    decision: "Approved",
    remarks: "",
  };
  expect(preflight(c, "Coordinator", "2026-12-13")).toMatchObject({
    columns: { internship_opportunities: { opp_status: "approved" } },
  });
  expect(preflight(c, "Company Supervisor", "2026-12-13").status).toBe(403);
  expect(
    preflight({ ...c, stage: "Company" }, "Coordinator", "2026-12-13").status,
  ).toBe(403);
  expect(
    preflight({ ...c, decision: "Rejected" }, "Coordinator", "2026-12-13")
      .status,
  ).toBe(422);
  expect(
    preflight(
      { type: "opportunity.activate", id: "4", active: true },
      "Student",
      "2026-12-13",
    ).status,
  ).toBe(403);
});
test("catalog fails closed on invalid sessions, other roles and partial responses", async () => {
  const req = new Request("http://localhost");
  const order = vi
    .fn()
    .mockResolvedValueOnce({ data: [], count: 1 })
    .mockResolvedValueOnce({ data: [], count: 0 });
  const from = vi.fn(() => ({ select: () => ({ order }) }));
  const actor = (role: string) =>
    ({ role, userId: 1, admin: { from } }) as unknown as Awaited<
      ReturnType<typeof resolveRole>
    >;
  vi.mocked(resolveRole)
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(actor("Student"))
    .mockResolvedValue(actor("Coordinator"));
  expect((await GET(req)).status).toBe(401);
  expect((await GET(req)).status).toBe(403);
  expect(from).not.toHaveBeenCalled();
  expect((await GET(req)).status).toBe(503);
  expect(await (await GET(req)).json()).toEqual([]);
});
