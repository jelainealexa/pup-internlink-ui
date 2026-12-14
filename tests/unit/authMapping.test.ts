import { test, expect } from "vitest";
import { identityFor, mappedRole } from "../../app/lib/authMapping";
import { createSeed } from "../../app/lib/seed";
test("upgraded identities preserve five roles and deny inactive users", async () => {
  const { accounts } = await createSeed();
  expect(accounts).toHaveLength(13);
  expect(new Set(accounts.map((a) => a.role)).size).toBe(5);
  for (const a of accounts) {
    const id = identityFor(a);
    expect(mappedRole(id)).toBe(a.active ? a.role : null);
    expect(id).not.toHaveProperty("verifier");
  }
});
test("unrecognized and inconsistent roles fail closed", () => {
  for (const user_role of ["company", "student", "supervisor", "admin"]) {
    expect(
      mappedRole({ user_role, is_coordinator: true, account_status: "active" }),
    ).toBeNull();
  }
  expect(
    mappedRole({ user_role: "faculty", account_status: "active" }),
  ).toBeNull();
  expect(
    mappedRole({
      user_role: "faculty",
      is_coordinator: true,
      account_status: "suspended",
    }),
  ).toBeNull();
});
