import { attendanceCommand, attendanceData } from "../../lib/attendanceData";
import { resolveRole } from "../../server/identity";
import { limitedJson } from "../../server/limitedJson";

const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number, message: string) =>
  Response.json({ message }, { status, headers });
const unavailable = () =>
  fail(
    503,
    "Unable to confirm attendance. Reload to check the current record.",
  );
const denied = () =>
  fail(403, "You do not have access to this attendance record.");
async function handle(request: Request, write: boolean) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  const student = actor.role === "Student",
    supervisor = actor.role === "Intern Supervisor";
  if (
    !student &&
    !supervisor &&
    (write || !["Coordinator", "Faculty Adviser"].includes(actor.role))
  )
    return denied();
  const enabled = student
    ? process.env.INTERNLINK_STUDENT_MODE === "synthetic"
    : supervisor && process.env.INTERNLINK_PARTNER_MODE === "synthetic";
  if (!write) {
    const { data, error } = await actor.admin.rpc("il_attendance", {
      actor_id: actor.userId,
    });
    const parsed = attendanceData.safeParse(data);
    if (error || !parsed.success) return unavailable();
    return Response.json({ ...parsed.data, enabled }, { headers });
  }
  if (!enabled) return fail(503, "Attendance changes are disabled.");
  const raw = await limitedJson(request);
  if (raw instanceof Response) return raw;
  const parsed = attendanceCommand.safeParse(raw);
  if (!parsed.success)
    return fail(
      422,
      "Check your entry. Use a valid date, 1 to 720 working minutes and nonempty text.",
    );
  const { requestId, ...command } = parsed.data;
  if ((command.type === "review") !== supervisor) return denied();
  const { data, error } = await actor.admin.rpc("il_write_attendance", {
    actor_id: actor.userId,
    request_id: requestId,
    command,
  });
  if (!error && data === true)
    return Response.json({ saved: true }, { headers });
  switch (error?.code) {
    case "42501":
      return denied();
    case "23505":
      return fail(
        409,
        "An entry or open shift already exists. Reload before continuing.",
      );
    case "40001":
      return fail(
        409,
        "The record changed or is locked. Copy your edits and reload.",
      );
    case "IL003":
      return fail(
        409,
        "Attendance can only be submitted during the placement.",
      );
    case "23514":
    case "P0001":
      return fail(
        422,
        "Check the shift date and times in Manila. Work must have ended and total between 1 minute and 12 hours.",
      );
    default:
      return unavailable();
  }
}
export async function GET(request: Request) {
  try {
    return await handle(request, false);
  } catch {
    return unavailable();
  }
}
export async function POST(request: Request) {
  try {
    return await handle(request, true);
  } catch {
    return unavailable();
  }
}
