import { it, expect, vi } from "vitest";
import { validateFaculty } from "../../app/server/facultyValidation";
const draft = {
  type: "faculty.save",
  facultyNumber: "F001",
  departmentCode: "CS",
  firstName: "Demo",
  lastName: "Adviser",
  email: "Demo_Test@example.test",
  status: "pending",
};
const adviser = {
  faculty_no: "F001",
  is_coordinator: false,
  user_id: 1,
  user_role: "faculty",
};
const edit = { ...draft, id: "F001", status: "inactive" };
function actor(overrides: Record<string, unknown> = {}, role = "Coordinator") {
  const responses: Record<string, unknown[]> = {
    departments: [{ data: { department_code: "CS" } }],
    faculties: [{ data: null }],
    users: [
      { data: [] },
      { data: { user_role: "faculty", account_status: "active" } },
    ],
  };
  const calls: string[] = [];
  const from = vi.fn((table: string) => {
    const reply = () =>
      overrides[table] ?? responses[table]?.shift() ?? { count: 0 };
    const query = {
      select: () => query,
      eq: () => query,
      neq: () => query,
      ilike: (_: string, v: string) => {
        calls.push(v);
        return query;
      },
      maybeSingle: reply,
      limit: reply,
      then: (resolve: (v: unknown) => void) => resolve(reply()),
    };
    return query;
  });
  return {
    ctx: { role, admin: { from } } as unknown as Parameters<
      typeof validateFaculty
    >[0],
    from,
    calls,
  };
}
it("requires coordinator before any database lookup", async () => {
  const { ctx, from } = actor({}, "Faculty Adviser");
  expect((await validateFaculty(ctx, draft)).status).toBe(403);
  expect(from).not.toHaveBeenCalled();
});
it.each([
  { status: "active" },
  { is_coordinator: true },
  { firstName: " " },
  { facultyNumber: "1234567890123" },
  { id: "not-target" },
  { departmentCode: "" },
  { facultyNumber: "create" },
])("rejects invalid profile %j", async (change) => {
  const { ctx, from } = actor();
  expect((await validateFaculty(ctx, { ...draft, ...change })).status).toBe(
    422,
  );
  expect(from).not.toHaveBeenCalled();
});
it("checks email literally and never saves", async () => {
  const { ctx, calls } = actor();
  const r = await validateFaculty(ctx, draft);
  expect(await r.json()).toMatchObject({ saved: false, fieldsValid: true });
  expect(calls).toEqual(["demo\\_test@example.test"]);
});
it("rejects duplicate numbers, email, and unknown departments", async () => {
  expect(
    (await validateFaculty(actor({ faculties: { data: adviser } }).ctx, draft))
      .status,
  ).toBe(409);
  expect(
    (
      await validateFaculty(
        actor({ users: { data: [{ user_id: 2 }] } }).ctx,
        draft,
      )
    ).status,
  ).toBe(409);
  expect(
    (await validateFaculty(actor({ departments: { data: null } }).ctx, draft))
      .status,
  ).toBe(422);
});
it.each(["section_assignments", "internship_placements", "v_students"])(
  "blocks deactivation with %s",
  async (table) => {
    expect(
      (
        await validateFaculty(
          actor({ faculties: { data: adviser }, [table]: { count: 1 } }).ctx,
          edit,
        )
      ).status,
    ).toBe(409);
  },
);
it("does not authorize edits to coordinators or approve unknown counts", async () => {
  expect(
    (
      await validateFaculty(
        actor({ faculties: { data: { ...adviser, is_coordinator: true } } })
          .ctx,
        edit,
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await validateFaculty(
        actor({ faculties: { data: adviser }, v_students: { count: null } })
          .ctx,
        edit,
      )
    ).status,
  ).toBe(503);
  expect(
    (await validateFaculty(actor({ faculties: { data: adviser } }).ctx, edit))
      .status,
  ).toBe(200);
});
