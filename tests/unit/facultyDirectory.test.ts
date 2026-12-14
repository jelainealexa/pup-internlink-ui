import { it, expect, vi } from "vitest";
import { GET } from "../../app/api/coordinator/faculty/route";
import { resolveRole } from "../../app/server/identity";
vi.mock("../../app/server/identity", () => ({ resolveRole: vi.fn() }));
const row = {
  faculty_no: "SYN-F002",
  department_code: "SYN",
  is_coordinator: false,
  users: {
    first_name: "Test",
    last_name: "Adviser",
    email: "faculty@example.test",
    account_status: "active",
    user_role: "faculty",
  },
};
const request = new Request("http://localhost/api/coordinator/faculty");
function actor(role: string, data: unknown[] = [row], count = 1) {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue({ data, count }),
  };
  const from = vi.fn(() => query);
  vi.mocked(resolveRole).mockResolvedValueOnce({
    role,
    userId: 1,
    admin: { from },
  } as unknown as Awaited<ReturnType<typeof resolveRole>>);
  return { query, from };
}
it.each([
  "Student",
  "Faculty Adviser",
  "Intern Supervisor",
  "Company Supervisor",
])("blocks %s before the database query", async (role) => {
  const { from } = actor(role);
  expect((await GET(request)).status).toBe(403);
  expect(from).not.toHaveBeenCalled();
});
it("keeps coordinator records and extra identifiers out of the directory", async () => {
  const { query } = actor("Coordinator", [
    { ...row, user_id: 12, users: { ...row.users, auth_user_id: "hidden" } },
  ]);
  const result = await GET(request);
  expect(await result.json()).toEqual([row]);
  expect(query.eq).toHaveBeenCalledWith("is_coordinator", false);
  expect(result.headers.get("cache-control")).toContain("no-store");
});
it("rejects incomplete or incorrectly scoped rows", async () => {
  actor("Coordinator", [row], 2);
  expect((await GET(request)).status).toBe(503);
  actor("Coordinator", [{ ...row, is_coordinator: true }]);
  expect((await GET(request)).status).toBe(503);
});
