import { z } from "zod";
import type { resolveRole } from "./identity";
type Actor = Exclude<Awaited<ReturnType<typeof resolveRole>>, Response>;
const field = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((v) => !v.includes("\0"), "Invalid text");
const number = field(12);
export const facultyDraft = z
  .strictObject({
    type: z.literal("faculty.save"),
    id: number.optional(),
    facultyNumber: number,
    firstName: field(100),
    lastName: field(100),
    email: z.string().trim().toLowerCase().pipe(z.email().max(150)),
    departmentCode: field(10),
    status: z.enum(["pending", "active", "inactive", "suspended"]),
  })
  .superRefine((v, ctx) => {
    if (v.id !== undefined && v.facultyNumber !== v.id)
      ctx.addIssue({
        code: "custom",
        path: ["facultyNumber"],
        message: "The registered faculty number cannot change.",
      });
    if (!v.id && v.status !== "pending")
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message: "New accounts must start pending activation.",
      });
    if (["create", ".", ".."].includes(v.facultyNumber.toLowerCase()))
      ctx.addIssue({
        code: "custom",
        path: ["facultyNumber"],
        message: "Reserved route identifier.",
      });
  });
export function facultyProjection(input: z.infer<typeof facultyDraft>) {
  return {
    faculties: {
      faculty_no: input.facultyNumber,
      department_code: input.departmentCode,
      user_role: "faculty",
      is_coordinator: false,
    },
    users: {
      first_name: input.firstName,
      last_name: input.lastName,
      email: input.email,
      account_status: input.status,
      user_role: "faculty",
    },
  };
}

export async function validateFaculty(actor: Actor, raw: unknown) {
  const reply = (
    status: number,
    issues: { field: string; message: string }[] = [],
  ) =>
    Response.json(
      {
        scope: "faculty-preflight",
        saved: false,
        fieldsValid: status === 200,
        issues,
        mappingGaps:
          status === 200 ? ["Validation only. No invitation was sent."] : [],
      },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  const reject = (field: string, message: string, status = 409) =>
    reply(status, [{ field, message }]);
  if (actor.role !== "Coordinator") return reply(403);
  const parsed = facultyDraft.safeParse(raw);
  if (!parsed.success)
    return reply(
      422,
      parsed.error.issues.map((i) => ({
        field: i.path.join(".") || "command",
        message: i.message,
      })),
    );
  const input = parsed.data;
  const { faculties: f, users: u } = facultyProjection(input);
  const db = actor.admin;
  try {
    const dept = await db
      .from("departments")
      .select("department_code")
      .eq("department_code", f.department_code)
      .maybeSingle();
    if (dept.error) return reply(503);
    if (!dept.data)
      return reject("departmentCode", "Choose a registered department.", 422);
    const existing = await db
      .from("faculties")
      .select("faculty_no,user_id,is_coordinator,user_role")
      .eq("faculty_no", f.faculty_no)
      .maybeSingle();
    if (existing.error) return reply(503);
    const row = existing.data;
    if (!input.id && row)
      return reject("facultyNumber", "Faculty number already registered.");
    if (
      input.id &&
      (!row ||
        row.is_coordinator !== false ||
        row.user_role !== "faculty" ||
        !Number.isSafeInteger(row.user_id))
    )
      return reject("facultyNumber", "Adviser record unavailable.", 404);
    // Treat SQL pattern characters in email addresses as literals.
    const pattern = u.email.replace(/[\\%_]/g, "\\$&");
    let duplicate = db.from("users").select("user_id").ilike("email", pattern);
    if (row) duplicate = duplicate.neq("user_id", row.user_id);
    const match = await duplicate.limit(1);
    if (match.error || !match.data) return reply(503);
    if (match.data.length)
      return reject("email", "Email address already registered.");
    if (row) {
      const owner = await db
        .from("users")
        .select("account_status,user_role")
        .eq("user_id", row.user_id)
        .maybeSingle();
      if (owner.error) return reply(503);
      if (owner.data?.user_role !== "faculty")
        return reject("facultyNumber", "Faculty account unavailable.", 404);
      const prior = owner.data.account_status;
      if (
        prior !== input.status &&
        (!["active", "inactive"].includes(prior) ||
          !["active", "inactive"].includes(input.status))
      )
        return reject(
          "status",
          "Pending and suspended accounts require a separate access workflow.",
        );
      if (prior === "active" && input.status === "inactive") {
        const checks = await Promise.all([
          db
            .from("section_assignments")
            .select("assignment_id", { count: "exact", head: true })
            .eq("faculty_no", f.faculty_no),
          db
            .from("v_students")
            .select("student_no", { count: "exact", head: true })
            .eq("adviser_id", f.faculty_no),
          db
            .from("internship_placements")
            .select("placement_id", { count: "exact", head: true })
            .eq("adviser_id", f.faculty_no)
            .eq("placement_status", "active"),
        ]);
        if (checks.some((x) => x.error || x.count === null)) return reply(503);
        if (checks.some((x) => x.count !== 0))
          return reject(
            "status",
            "Reassign students and sections and resolve ongoing placements before deactivation.",
          );
      }
    }
    return reply(200);
  } catch {
    return reply(503);
  }
}
