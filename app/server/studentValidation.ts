import type { resolveRole } from "./identity";
import { sectionLabel } from "../lib/rules";
import { studentInput } from "./preflight";

export const studentNumberPattern =
  /^([0-9]{12}|[0-9]{4}-[0-9]{5}-[A-Z]{2}-[0-9])$/;

type Actor = Exclude<Awaited<ReturnType<typeof resolveRole>>, Response>;
export async function validateRegistration(actor: Actor, raw: unknown) {
  const reply = (
    status: number,
    field = "",
    message = "",
    mappingGaps: string[] = [],
  ) =>
    Response.json(
      {
        scope: "student-registration",
        fieldsValid: status === 200,
        saved: false,
        issues: field ? [{ field, message }] : [],
        mappingGaps,
      },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  if (actor.role !== "Faculty Adviser") return reply(403);
  const result = studentInput.safeParse(raw);
  if (!result.success) return reply(422, "input", "Invalid student details.");
  const v = result.data;
  if (!studentNumberPattern.test(v.studentNumber))
    return reply(
      422,
      "studentNumber",
      "Use 12 digits or the format 2023-01957-MN-0.",
    );
  const section = sectionLabel(v.section, v.yearLevel);
  const year = parseInt(v.yearLevel, 10);
  if (!section || section.length > 10)
    return reply(422, "section", "Use a section of up to 10 characters.");
  if (v.email.length > 150)
    return reply(422, "email", "Use an email of up to 150 characters.");
  if (v.program.length > 10)
    return reply(422, "program", "Choose a registered program code.");
  const db = actor.admin;
  try {
    const faculty = await db
      .from("faculties")
      .select("faculty_no")
      .eq("user_id", actor.userId)
      .eq("is_coordinator", false)
      .eq("user_role", "faculty")
      .maybeSingle();
    if (faculty.error) return reply(503);
    if (!faculty.data?.faculty_no) return reply(403);
    const [program, assignment, number, email] = await Promise.all([
      db
        .from("programs")
        .select("program_code")
        .eq("program_code", v.program)
        .maybeSingle(),
      db
        .from("section_assignments")
        .select("faculty_no")
        .eq("program_code", v.program)
        .eq("year_level", year)
        .eq("section", section)
        .maybeSingle(),
      db
        .from("students")
        .select("student_no")
        .ilike("student_no", v.studentNumber.replace(/[\\%_]/g, "\\$&"))
        .maybeSingle(),
      db
        .from("users")
        .select("user_id")
        .ilike("email", v.email.replace(/[\\%_]/g, "\\$&"))
        .limit(1),
    ]);
    if (
      [program, assignment, number, email].some((r) => r.error) ||
      !email.data
    )
      return reply(503);
    if (!program.data)
      return reply(422, "program", "Select a registered program code.");
    if (
      !assignment.data ||
      assignment.data.faculty_no !== faculty.data.faculty_no
    )
      return reply(
        409,
        "section",
        "Ask a coordinator to assign this section to you before registration.",
      );
    if (number.data || email.data.length)
      return reply(
        409,
        "studentNumber",
        "The student number or email is already registered.",
      );
    const enabled =
      process.env.INTERNLINK_STUDENT_MODE === "synthetic" &&
      (process.env.INTERNLINK_REGISTRATION_SECRET?.length ?? 0) >= 32;
    if (
      enabled &&
      (!v.email.endsWith("@example.test") || v.studentNumber.length > 15)
    )
      return reply(
        422,
        "input",
        "Use an @example.test address and up to 15 characters for the student number.",
      );
    const gaps = enabled ? [] : ["Registration and activation are disabled."];
    if (!enabled && v.studentNumber.length > 12)
      gaps.push(
        "The complete student number exceeds the current 12-character database limit.",
      );

    return reply(200, "", "", gaps);
  } catch {
    return reply(503);
  }
}
