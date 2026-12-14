import { weeklyCommand, weeklyData } from "../../lib/weeklyData";
import { resolveRole } from "../../server/identity";
import { limitedJson } from "../../server/limitedJson";

const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number, message: string) =>
  Response.json({ message }, { status, headers });
const unavailable = () =>
  fail(
    503,
    "Unable to confirm weekly reports. Reload to check the current record.",
  );
const denied = () => fail(403, "You do not have access to this weekly report.");
async function handle(request: Request, write: boolean) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  const student = actor.role === "Student",
    supervisor = actor.role === "Intern Supervisor";
  const adviser = actor.role === "Faculty Adviser";
  if (
    !student &&
    !supervisor &&
    !adviser &&
    (write || actor.role !== "Coordinator")
  )
    return denied();
  const enabled =
    student || adviser
      ? process.env.INTERNLINK_STUDENT_MODE === "synthetic"
      : supervisor && process.env.INTERNLINK_PARTNER_MODE === "synthetic";
  if (!write) {
    const { data, error } = await actor.admin.rpc("il_weekly", {
      actor_id: actor.userId,
    });
    const parsed = weeklyData.safeParse(data);
    if (error || !parsed.success) return unavailable();
    return Response.json({ ...parsed.data, enabled }, { headers });
  }
  if (!enabled) return fail(503, "Weekly report changes are disabled.");
  const raw = await limitedJson(request);
  if (raw instanceof Response) return raw;
  const parsed = weeklyCommand.safeParse(raw);
  if (!parsed.success)
    return fail(422, "Select a valid week and enter 1 to 2000 characters.");
  const { requestId, ...command } = parsed.data;
  if (command.type !== (student ? "submit" : adviser ? "remark" : "review"))
    return denied();
  const { data, error } = await actor.admin.rpc("il_write_weekly", {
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
        "The week or request is already recorded. Reload before continuing.",
      );
    case "40001":
      return fail(
        409,
        "The record changed or is locked. Copy your edits and reload.",
      );
    case "23514":
    case "P0001":
      return fail(
        422,
        "Check the placement dates and linked attendance for this week.",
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
