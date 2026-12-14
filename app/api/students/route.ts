import { createHmac, createHash } from "node:crypto";
import { z } from "zod";
import { studentRows, programRows } from "../../lib/studentDirectory";
import { resolveRole } from "../../server/identity";
import { studentNumberPattern } from "../../server/studentValidation";
import { studentInput } from "../../server/preflight";
import { sectionLabel } from "../../lib/rules";
import { limitedJson } from "../../server/limitedJson";

const send = (body: object, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (status: number, message: string) =>
  send({ saved: false, message }, status);
const unavailable = () => fail(503, "Student records are unavailable.");
function registrationSecret() {
  const key = process.env.INTERNLINK_REGISTRATION_SECRET;
  return process.env.INTERNLINK_STUDENT_MODE === "synthetic" &&
    key &&
    key.length >= 32
    ? key
    : null;
}
export async function GET(request: Request) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  const adviser = actor.role === "Faculty Adviser";
  if (!adviser && actor.role !== "Coordinator")
    return fail(403, "Access denied.");
  const db = actor.admin;
  try {
    if (new URL(request.url).searchParams.get("view") === "programs") {
      if (!adviser) return fail(403, "Access denied.");
      const { data, error, count } = await db
        .from("programs")
        .select("program_code,program_name", { count: "exact" })
        .order("program_name");
      const rows = programRows.safeParse(data);
      if (error || !rows.success || rows.data.length !== count)
        return unavailable();
      return send({
        programs: rows.data,
        registration: !!registrationSecret(),
      });
    }
    let number: string | undefined;
    if (adviser) {
      const { data, error } = await db
        .from("faculties")
        .select("faculty_no")
        .eq("user_id", actor.userId)
        .eq("user_role", "faculty")
        .eq("is_coordinator", false)
        .maybeSingle();
      if (error) return unavailable();
      if (!data?.faculty_no) return fail(403, "Access denied.");
      number = data.faculty_no;
    }
    let query = db
      .from("il_student_directory")
      .select(
        "student_no,first_name,last_name,email,program_code,year_level,section,adviser_id,account_status,history",
        { count: "exact" },
      );
    if (number) query = query.eq("adviser_id", number);
    const { data, error, count } = await query.order("student_no");
    const rows = studentRows.safeParse(data);
    if (
      error ||
      !rows.success ||
      rows.data.length !== count ||
      rows.data.some((r) => adviser && r.adviser_id !== number)
    )
      return unavailable();
    return send(rows.data);
  } catch {
    return unavailable();
  }
}
export async function POST(request: Request) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  if (actor.role !== "Faculty Adviser")
    return fail(403, "Only a Faculty Adviser may register students.");
  const secret = registrationSecret();
  if (!secret) return fail(503, "Student registration is disabled.");
  const raw = await limitedJson(request);
  if (raw instanceof Response) return raw;
  const result = z
    .strictObject({
      requestId: z.uuid(),
      input: studentInput.omit({ academicYear: true }),
    })
    .safeParse(raw);
  if (!result.success)
    return fail(422, "Check the student details and mobile number.");
  const { requestId, input } = result.data;
  if (!studentNumberPattern.test(input.studentNumber))
    return fail(422, "Use 12 digits or the format 2023-01957-MN-0.");
  const entry = {
    ...input,
    yearLevel: parseInt(input.yearLevel, 10),
    section: sectionLabel(input.section, input.yearLevel),
  };
  if (
    !entry.email.endsWith("@example.test") ||
    entry.email.length > 150 ||
    entry.program.length > 10 ||
    !entry.section ||
    entry.section.length > 10
  )
    return fail(
      422,
      "Use a synthetic @example.test email and check student number, program and section lengths.",
    );
  const temporary = createHmac("sha256", secret)
    .update(JSON.stringify([actor.userId, requestId, entry]))
    .digest("base64url");
  const proof = createHash("sha256").update(temporary).digest("hex");
  const { data, error } = await actor.admin.rpc("il_register_student", {
    actor_id: actor.userId,
    request_id: requestId,
    entry,
    proof,
  });
  if (!error && data === true) return send({ saved: true, temporary });
  if (error?.code === "42501")
    return fail(403, "Check your adviser and section assignment.");
  if (error?.code === "23505")
    return fail(409, "Student number, email or request already used.");
  if (["23514", "23503"].includes(error?.code ?? ""))
    return fail(422, "Check the registered program, year and section.");
  return fail(
    503,
    "Registration could not be confirmed. Retry the same submission.",
  );
}
