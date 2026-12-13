import { expect, test } from "vitest";
import { POST } from "../../app/api/student-activation/route";

const payload = {
  type: "account.activate",
  email: "test@example.test",
  studentNumber: "2023-01957-MN-0",
  token: "Temporary1",
  password: "Changed123",
  confirmPassword: "Changed123",
};
function submit(input: unknown) {
  return POST(
    new Request("http://localhost/api/student-activation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
}
test.each([
  { studentNumber: " " },
  { email: "not valid" },
  { role: "Coordinator" },
  { confirmPassword: "mismatch" },
  { token: "Changed123" },
  { firstName: " ".repeat(5) },
])("rejects invalid activation %j", async (fields) => {
  expect((await submit({ ...payload, ...fields })).status).toBe(422);
});
test("valid fields cannot report success without hosted activation support", async () => {
  expect((await submit(payload)).status).toBe(503);
});
