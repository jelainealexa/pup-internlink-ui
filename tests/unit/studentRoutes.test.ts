import { expect, it, vi, beforeEach, afterEach } from "vitest";
import { GET, POST } from "../../app/api/students/route";
import { POST as activate } from "../../app/api/student-activation/route";
const { resolveRole, createClient } = vi.hoisted(() => ({
  resolveRole: vi.fn(),
  createClient: vi.fn(),
}));
vi.mock("../../app/server/identity", () => ({ resolveRole }));
vi.mock("@supabase/supabase-js", () => ({ createClient }));
const input = {
  studentNumber: "2023-01957-MN-0",
  email: "student@example.test",
  firstName: "Test",
  lastName: "Student",
  contactNo: "09123456789",
  program: "BSIT",
  yearLevel: "4th Year",
  section: "4-A",
};
const requestId = "ff4eb346-a847-4096-988b-a952486d12c0";
const req = (body: object = { input, requestId }) =>
  new Request("http://localhost/api/students", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const row = {
  student_no: input.studentNumber,
  email: input.email,
  first_name: "Test",
  last_name: "Student",
  program_code: "BSIT",
  year_level: 4,
  section: "A",
  adviser_id: "F1",
  account_status: "pending",
  extra: "secret",
};
const rpc = vi.fn(),
  createUser = vi.fn(),
  order = vi.fn(),
  single = vi.fn();
const query = {
  eq: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn(),
  order,
  single,
};
const admin = {
  rpc,
  from: vi.fn(() => query),
  auth: { admin: { createUser } },
};
beforeEach(() => {
  vi.stubEnv("INTERNLINK_STUDENT_MODE", "synthetic");
  vi.stubEnv("INTERNLINK_REGISTRATION_SECRET", "x".repeat(32));
  vi.stubEnv(
    "NEXT_PUBLIC_SUPABASE_URL",
    "https://ioeakvlajwsouwtdbcoh.supabase.co",
  );
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
  createClient.mockReturnValue(admin);
  resolveRole.mockResolvedValue({ role: "Faculty Adviser", userId: 5, admin });
  query.maybeSingle.mockResolvedValue({ data: { faculty_no: "F1" } });
  order.mockResolvedValue({ data: [row], count: 1 });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("restricts the student list, strips extra columns and rejects partial or leaked results", async () => {
  const list = await (await GET(req())).json();
  expect(list[0].student_no).toBe(input.studentNumber);
  expect(list[0].extra).toBeUndefined();
  expect(query.eq).toHaveBeenCalledWith("adviser_id", "F1");
  order
    .mockResolvedValueOnce({ data: [row], count: 2 })
    .mockResolvedValueOnce({ data: [{ ...row, adviser_id: "F2" }], count: 1 });
  expect((await GET(req())).status).toBe(503);
  expect((await GET(req())).status).toBe(503);
});
it("allows coordinator reads only and denies unrelated roles", async () => {
  resolveRole
    .mockResolvedValueOnce({ role: "Coordinator", admin })
    .mockResolvedValueOnce({ role: "Coordinator", admin })
    .mockResolvedValueOnce({ role: "Student", admin });
  expect((await GET(req())).status).toBe(200);
  expect((await POST(req())).status).toBe(403);
  expect((await GET(req())).status).toBe(403);
  expect(rpc).not.toHaveBeenCalled();
});
it("rejects malformed student numbers even when validation is skipped", async () => {
  const response = await POST(
    req({ input: { ...input, studentNumber: "2023-01957-mn-0" }, requestId }),
  );
  expect(response.status).toBe(422);
  expect(rpc).not.toHaveBeenCalled();
});
it("denies disabled writes, actor injection, non-synthetic addresses and oversized bodies", async () => {
  expect((await POST(req({ input, requestId, actor: 1 }))).status).toBe(422);
  expect(
    (
      await POST(
        req({ input: { ...input, email: "test@example.org" }, requestId }),
      )
    ).status,
  ).toBe(422);
  expect((await POST(req({ a: "t".repeat(9000) }))).status).toBe(413);
  vi.stubEnv("INTERNLINK_STUDENT_MODE", "");
  expect((await POST(req())).status).toBe(503);
  expect(rpc).not.toHaveBeenCalled();
});
it("binds the temporary password to a committed request without sending it to the database", async () => {
  rpc
    .mockResolvedValueOnce({ data: true })
    .mockResolvedValueOnce({ data: true })
    .mockResolvedValueOnce({ error: { code: "23505" } });
  const first = await (await POST(req())).json();
  expect(first.temporary).toHaveLength(43);
  expect(await (await POST(req())).json()).toEqual(first);
  expect(rpc.mock.calls[0][1]).toMatchObject({
    actor_id: 5,
    entry: { section: "A", yearLevel: 4, studentNumber: input.studentNumber },
  });
  expect(JSON.stringify(rpc.mock.calls)).not.toContain(first.temporary);
  expect((await POST(req())).status).toBe(409);
});
it("checks the ticket at both steps and verifies the resulting active link", async () => {
  const verify = {
    type: "account.verify-activation",
    studentNumber: input.studentNumber,
    email: input.email,
    token: "Fictional1!",
  };
  const final = {
    ...verify,
    type: "account.activate",
    password: "Fictional2!",
    confirmPassword: "Fictional2!",
  };
  rpc.mockResolvedValue({ data: requestId });
  expect(await (await activate(req(verify))).json()).toEqual({
    verified: true,
  });
  expect(createUser).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({ data: null });
  expect((await activate(req(final))).status).toBe(403);
  expect(createUser).not.toHaveBeenCalled();
  createUser.mockResolvedValue({ data: { user: { id: "new" } } });
  single
    .mockResolvedValueOnce({ data: null })
    .mockResolvedValueOnce({ data: { user_id: 8 } });
  expect((await activate(req(final))).status).toBe(503);
  expect(await (await activate(req(final))).json()).toEqual({
    activated: true,
  });
  expect(createUser).toHaveBeenCalledWith(
    expect.objectContaining({ app_metadata: { il_ticket: requestId } }),
  );
});
