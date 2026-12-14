import { it, expect } from "vitest";
import { validateRegistration } from "../../app/server/studentValidation";
const draft = {
  studentNumber: "2023-01957-MN-0",
  academicYear: "2026-2027",
  firstName: "Synthetic",
  lastName: "Student",
  email: "test@example.test",
  yearLevel: "4th Year",
  program: "BSIT",
  section: "4-A",
};
it("rejects malformed numbers before querying profiles", async () => {
  const { actor, calls } = setup();
  const response = await validateRegistration(actor, {
    ...draft,
    studentNumber: "2023-01957-mn-0",
  });
  expect(response.status).toBe(422);
  expect(calls).toEqual([]);
});
function setup(custom: Record<string, unknown> = {}) {
  const calls: unknown[] = [];
  const data: Record<string, unknown> = {
    faculties: { faculty_no: "F1" },
    programs: { program_code: "BSIT" },
    section_assignments: { faculty_no: "F1" },
    students: null,
    users: [],
    ...custom,
  };
  function from(table: string) {
    const finish = () => ({ data: data[table] });
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => {
        calls.push([k, v]);
        return q;
      },
      ilike: (k: string, v: string) => {
        calls.push([k, v]);
        return q;
      },
      maybeSingle: finish,
      limit: finish,
    };
    return q;
  }
  return {
    actor: {
      role: "Faculty Adviser",
      userId: 7,
      admin: { from },
    } as unknown as Parameters<typeof validateRegistration>[0],
    calls,
  };
}
it("preserves the full number and resolves year and section", async () => {
  const { actor, calls } = setup();
  const r = await validateRegistration(actor, draft);
  expect(await r.json()).toMatchObject({
    saved: false,
    fieldsValid: true,
    mappingGaps: expect.arrayContaining([
      expect.stringContaining("12-character"),
    ]),
  });
  expect(calls).toEqual(
    expect.arrayContaining([
      ["student_no", draft.studentNumber],
      ["year_level", 4],
      ["section", "A"],
      ["user_id", 7],
    ]),
  );
});
it.each([
  [{ faculties: null }, 403],
  [{ programs: null }, 422],
  [{ section_assignments: null }, 409],
  [{ students: { student_no: "a" } }, 409],
  [{ users: [{ user_id: 9 }] }, 409],
  [{ section_assignments: { faculty_no: "F2" } }, 409],
] as const)("rejects invalid registration %j", async (overrides, status) => {
  expect(
    (await validateRegistration(setup(overrides).actor, draft)).status,
  ).toBe(status);
});

it("rejects a malformed mobile number", async () => {
  expect(
    (await validateRegistration(setup().actor, { ...draft, contactNo: "123" }))
      .status,
  ).toBe(422);
});
