import type { resolveRole } from "./identity";
type Actor = Exclude<Awaited<ReturnType<typeof resolveRole>>, Response>;
type Application =
  | { type: "application.create"; studentId: string; opportunityId: string }
  | {
      type: "application.decide";
      id: string;
      decision: "Accepted" | "Rejected";
    };
const validId = (v: string) =>
  /^[1-9]\d{0,9}$/.test(v) && Number(v) <= 2147483647;
export async function checkApplication(
  actor: Actor,
  command: Application,
  today: string,
) {
  const db = actor.admin;
  const reply = (status: number, message: string) =>
    Response.json(
      {
        scope: "application-preflight",
        fieldsValid: status === 200,
        saved: false,
        issues: status === 200 ? [] : [{ field: "application", message }],
        mappingGaps:
          status === 200
            ? [
                "Recheck eligibility and available slots in the write transaction.",
              ]
            : [],
      },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  const deny = () => reply(403, "Access denied.");
  const unavailable = () => reply(503, "Application checks unavailable.");
  try {
    if (command.type === "application.decide") {
      if (actor.role !== "Company Supervisor" || !validId(command.id))
        return deny();
      const staff = await db
        .from("company_staff")
        .select("company_id,staff_id")
        .eq("user_id", actor.userId)
        .eq("user_role", "company")
        .single();
      if (staff.error || !staff.data) return deny();
      const app = await db
        .from("applications")
        .select(
          "application_status,opportunity_id,internship_opportunities!inner(company_id)",
        )
        .eq("application_id", Number(command.id))
        .eq("internship_opportunities.company_id", staff.data.company_id)
        .maybeSingle();
      if (app.error) return unavailable();
      if (!app.data) return deny();
      if (app.data.application_status !== "pending")
        return reply(409, "This application has already been decided.");
      if (command.decision === "Accepted") {
        const slots = await db
          .from("v_opportunity_slots")
          .select("available_slots")
          .eq("opportunity_id", app.data.opportunity_id)
          .single();
        if (slots.error || !Number.isSafeInteger(slots.data?.available_slots))
          return unavailable();
        if (slots.data.available_slots < 1)
          return reply(409, "No slots available.");
      }
      return reply(200, "");
    }
    if (actor.role !== "Student" || !validId(command.opportunityId))
      return deny();
    const student = await db
      .from("students")
      .select("student_no,program_code")
      .eq("user_id", actor.userId)
      .single();
    if (student.error || student.data?.student_no !== command.studentId)
      return deny();
    const number = student.data.student_no;
    const id = Number(command.opportunityId);
    const posting = await db
      .from("v_opportunity_list")
      .select(
        "company_id,program_codes,application_deadline,opp_status,available_slots",
      )
      .eq("opportunity_id", id)
      .maybeSingle();
    if (posting.error) return unavailable();
    const p = posting.data;
    if (
      !p ||
      p.opp_status !== "active" ||
      !Number.isSafeInteger(p.available_slots) ||
      p.available_slots < 1 ||
      (p.application_deadline && p.application_deadline < today)
    )
      return reply(409, "Posting is unavailable.");
    if (
      p.program_codes !== null &&
      (!Array.isArray(p.program_codes) ||
        (p.program_codes.length > 0 &&
          !p.program_codes.includes(student.data.program_code)))
    )
      return reply(409, "Your program is not listed for this posting.");
    const [company, requirements, submissions, previous] = await Promise.all([
      db
        .from("companies")
        .select("is_active,moa_start,moa_end")
        .eq("company_id", p.company_id)
        .single(),
      db
        .from("requirements")
        .select("requirement_id", { count: "exact" })
        .eq("is_mandatory", true)
        .eq("phase", "before")
        .eq("required_to_apply", true),
      db
        .from("student_submissions")
        .select("requirement_id", { count: "exact" })
        .eq("student_no", number)
        .eq("submission_status", "accepted"),
      db
        .from("applications")
        .select("application_id")
        .eq("student_no", number)
        .eq("opportunity_id", id)
        .limit(1),
    ]);
    if (
      company.error ||
      requirements.error ||
      submissions.error ||
      previous.error ||
      !company.data ||
      !previous.data ||
      !requirements.data ||
      !submissions.data ||
      requirements.count !== requirements.data.length ||
      submissions.count !== submissions.data.length
    )
      return unavailable();
    if (
      !company.data.is_active ||
      !(company.data.moa_start <= today && today <= company.data.moa_end)
    )
      return reply(409, "The company agreement is not current.");
    if (previous.data.length) return reply(409, "Application already exists.");
    const accepted = new Set(submissions.data.map((r) => r.requirement_id));
    if (requirements.data.some((r) => !accepted.has(r.requirement_id)))
      return reply(409, "Complete all required application documents.");
    return reply(200, "");
  } catch {
    return unavailable();
  }
}
