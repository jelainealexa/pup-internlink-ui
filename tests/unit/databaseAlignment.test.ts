import { it, expect } from "vitest";
import { checkApplication } from "../../app/server/applicationValidation";
import { preflight } from "../../app/server/preflight";
const today = "2026-12-13",
  studentId = "2023-01957-MN-0";
const apply = {
  type: "application.create" as const,
  studentId,
  opportunityId: "8",
};
const decide = {
  type: "application.decide" as const,
  id: "1",
  decision: "Accepted" as const,
};
const post = {
  opp_status: "active",
  application_deadline: today,
  program_codes: ["CS"],
  available_slots: 1,
  company_id: 2,
};
function actor(role: string, override: Record<string, unknown> = {}) {
  const rows: Record<string, unknown> = {
    students: { student_no: studentId, program_code: "CS" },
    v_opportunity_list: post,
    companies: { is_active: true, moa_start: today, moa_end: today },
    requirements: [{ requirement_id: 5 }],
    student_submissions: [{ requirement_id: 5 }],
    applications:
      role === "Student"
        ? []
        : { opportunity_id: 8, application_status: "pending" },
    company_staff: { company_id: 2, staff_id: 7 },
    v_opportunity_slots: { available_slots: 1 },
    ...override,
  };
  const calls: unknown[] = [];
  const from = (name: string) => {
    const data = rows[name];
    const result = { data, count: Array.isArray(data) ? data.length : null };
    const q = {
      select: () => q,
      eq: (key: string, v: unknown) => {
        calls.push([key, v]);
        return q;
      },
      single: () => result,
      maybeSingle: () => result,
      limit: () => result,
      then: (resolve: (v: unknown) => void) => resolve(result),
    };
    return q;
  };
  return {
    ctx: { role, userId: 4, admin: { from } } as unknown as Parameters<
      typeof checkApplication
    >[0],
    calls,
  };
}
it("checks only required_to_apply documents for the signed-in student", async () => {
  const { ctx, calls } = actor("Student");
  expect((await checkApplication(ctx, apply, today)).status).toBe(200);
  expect(calls).toEqual(
    expect.arrayContaining([
      ["is_mandatory", true],
      ["phase", "before"],
      ["required_to_apply", true],
      ["submission_status", "accepted"],
      ["student_no", studentId],
      ["user_id", 4],
    ]),
  );
  expect(
    (await checkApplication(ctx, { ...apply, studentId: "another" }, today))
      .status,
  ).toBe(403);
});
it.each([
  { student_submissions: [] },
  { applications: [{}] },
  { v_opportunity_list: { ...post, program_codes: ["IT"] } },
  { v_opportunity_list: { ...post, application_deadline: "2026-12-12" } },
  { companies: { is_active: false } },
  { v_opportunity_list: { ...post, available_slots: 0 } },
])("blocks ineligible applications %j", async (data) => {
  expect(
    (await checkApplication(actor("Student", data).ctx, apply, today)).status,
  ).toBe(409);
});
it("requires pending company-owned applications and a free slot to accept", async () => {
  const { ctx, calls } = actor("Company Supervisor", {
    v_opportunity_slots: { available_slots: 0 },
  });
  expect((await checkApplication(ctx, decide, today)).status).toBe(409);
  expect(calls).toContainEqual(["internship_opportunities.company_id", 2]);
  expect(
    (await checkApplication(ctx, { ...decide, decision: "Rejected" }, today))
      .status,
  ).toBe(200);
  expect(
    (
      await checkApplication(
        actor("Company Supervisor", {
          applications: { application_status: "withdrawn" },
        }).ctx,
        decide,
        today,
      )
    ).status,
  ).toBe(409);
  expect(
    (await checkApplication(actor("Intern Supervisor").ctx, decide, today))
      .status,
  ).toBe(403);
});
it("maps integer grades by role and excludes zero and fractions", () => {
  const grade = {
    type: "evaluation.submit",
    id: "4",
    comments: "Good",
    grade: 100,
  };
  expect(preflight(grade, "Faculty Adviser", today)).toMatchObject({
    columns: { evaluations: { score: 100, evaluation_type: "adviser" } },
  });
  expect(
    preflight({ ...grade, grade: 1 }, "Intern Supervisor", today),
  ).toMatchObject({
    columns: { evaluations: { score: 1, evaluation_type: "company" } },
  });
  for (const n of [0, 1.5, 101])
    expect(
      preflight({ ...grade, grade: n }, "Faculty Adviser", today).status,
    ).toBe(422);
});
it("distinguishes mandatory requirements and application gates, and weekly entries carry no hours", () => {
  expect(
    preflight(
      {
        type: "requirement.save",
        input: {
          name: "Certificate",
          description: "After training",
          classification: "Mandatory",
          phase: "After Internship",
          requiredToApply: false,
        },
      },
      "Coordinator",
      today,
    ),
  ).toMatchObject({
    columns: { requirements: { is_mandatory: true, required_to_apply: false } },
  });
  expect(
    preflight(
      {
        type: "report.weekly",
        placementId: "1",
        fromDate: today,
        toDate: today,
        attendanceIds: ["a"],
        tasks: "Test",
      },
      "Student",
      today,
    ),
  ).toMatchObject({
    columns: {
      progress_reports: {
        report_type: "weekly",
        report_date: "2026-12-07",
        hours_rendered: null,
      },
    },
  });
});
it.each([[], null])("accepts unrestricted postings %j", async (codes) => {
  const { ctx } = actor("Student", {
    v_opportunity_list: { ...post, program_codes: codes },
  });
  expect((await checkApplication(ctx, apply, today)).status).toBe(200);
});
