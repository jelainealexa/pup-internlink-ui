import type { Account, Role } from "./domain";

export const roleMap = {
  Student: "student",
  Coordinator: "faculty",
  "Faculty Adviser": "faculty",
  "Company Supervisor": "company",
  "Intern Supervisor": "supervisor",
} as const;

export function identityFor(account: Account) {
  if (!/^[a-z0-9]+@example\.test$/.test(account.email))
    throw new Error("Synthetic accounts only");
  return {
    seed_id: account.id,
    user_role: roleMap[account.role],
    is_coordinator: account.role === "Coordinator",
    account_status: account.active ? "active" : "inactive",
  };
}

export function mappedRole(value: unknown): Role | null {
  if (
    !value ||
    typeof value !== "object" ||
    !("user_role" in value) ||
    !("is_coordinator" in value) ||
    !("account_status" in value) ||
    value.account_status !== "active" ||
    typeof value.is_coordinator !== "boolean"
  )
    return null;
  if (value.user_role === "faculty")
    return value.is_coordinator ? "Coordinator" : "Faculty Adviser";
  if (value.is_coordinator) return null;
  switch (value.user_role) {
    case "student":
      return "Student";
    case "company":
      return "Company Supervisor";
    case "supervisor":
      return "Intern Supervisor";
    default:
      return null;
  }
}
