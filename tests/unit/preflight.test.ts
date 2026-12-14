import { expect, it, vi } from "vitest";
import { preflight } from "../../app/server/preflight";
import { POST } from "../../app/api/validate/route";
import { canDecide } from "../../app/server/identity";
const today = "2026-12-13";
const student = {
  studentNumber: "2023-01957-MN-0",
  firstName: " Test ",
  lastName: "Example",
  email: "Test@Example.test",
  yearLevel: "4th Year",
  section: "4-A",
  program: "BSIT",
  academicYear: "2026-2027",
};
const validate = (input: unknown) =>
  preflight({ type: "student.save", input }, "Faculty Adviser", today);
it("preserves complete identifiers, flags storage gaps and normalizes sections", () => {
  expect(validate(student)).toMatchObject({
    status: 200,
    columns: {
      users: { email: "test@example.test", first_name: "Test" },
      students: {
        student_no: student.studentNumber,
        year_level: 4,
        section: "A",
      },
    },
    gaps: expect.arrayContaining([expect.stringContaining("12 characters")]),
  });
});
it.each([
  { email: "wrong" },
  { registeredBy: "self" },
  { academicYear: "2026-2028" },
  { section: " " },
  { studentNumber: 1957 },
  { role: "Coordinator" },
  { yearLevel: "-1" },
])("rejects invalid or server-owned input %j", (fields) => {
  expect(validate({ ...student, ...fields }).status).toBe(422);
});
it("checks hours, weekly ranges and duplicate entries", () => {
  const week = {
    type: "report.weekly",
    placementId: "1",
    fromDate: "2026-12-01",
    toDate: "2026-12-07",
    tasks: "Testing",
    attendanceIds: ["a", "b"],
  };
  expect(preflight(week, "Student", today).status).toBe(200);
  for (const change of [
    { toDate: "2026-12-08" },
    { attendanceIds: ["a", "a"] },
    { toDate: "2026-11-31" },
    { hours: 1 },
  ])
    expect(preflight({ ...week, ...change }, "Student", today).status).toBe(
      422,
    );
  const work = {
    type: "attendance.create",
    placementId: "1",
    date: today,
    hours: 12,
    activity: "Test",
  };
  for (const change of [{ hours: 0 }, { hours: 12.1 }, { date: "2026-12-14" }])
    expect(preflight({ ...work, ...change }, "Student", today).status).toBe(
      422,
    );
});
it("keeps PUP marks out of integer score", () => {
  const grade = {
    type: "evaluation.submit",
    id: "1",
    gradeScale: "PUP",
    grade: "INC",
    comments: "Test",
  };
  expect(preflight(grade, "Faculty Adviser", today)).toMatchObject({
    status: 200,
    columns: {},
    gaps: [expect.stringContaining("score")],
  });
  expect(preflight(grade, "Intern Supervisor", today).status).toBe(403);
  expect(
    preflight({ ...grade, grade: "A" }, "Faculty Adviser", today).status,
  ).toBe(422);
});
it("distinguishes supervisor roles and maps approval terms", () => {
  const cmd = {
    type: "application.decide",
    id: "1",
    decision: "Accepted",
    reason: "",
  };
  expect(preflight(cmd, "Company Supervisor", today)).toMatchObject({
    columns: { applications: { application_status: "accepted" } },
  });
  expect(preflight(cmd, "Intern Supervisor", today).status).toBe(403);
  expect(
    preflight({ ...cmd, decision: "Rejected" }, "Company Supervisor", today)
      .status,
  ).toBe(422);
  expect(
    preflight(
      { ...cmd, type: "submission.review", decision: "Approved" },
      "Faculty Adviser",
      today,
    ),
  ).toMatchObject({
    columns: { student_submissions: { submission_status: "accepted" } },
  });
});
it("requires the linked company in the actual application query", async () => {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: { company_id: 4 } }),
    maybeSingle: vi
      .fn()
      .mockResolvedValueOnce({ data: null })
      .mockResolvedValueOnce({ data: { application_id: 8 } }),
  };
  const actor = {
    role: "Company Supervisor",
    userId: 3,
    admin: { from: () => query },
  } as unknown as Parameters<typeof canDecide>[0];
  expect(await canDecide(actor, "8")).toBe(false);
  expect(query.eq).toHaveBeenCalledWith(
    "internship_opportunities.company_id",
    4,
  );
  expect(query.eq).toHaveBeenCalledWith("user_id", 3);
  expect(await canDecide(actor, "8")).toBe(true);
  expect(await canDecide(actor, "8,9")).toBe(false);
});
it("rejects anonymous requests before parsing", async () => {
  expect(
    (
      await POST(
        new Request("http://localhost/api/validate", {
          method: "POST",
          body: "{}",
        }),
      )
    ).status,
  ).toBe(401);
});
