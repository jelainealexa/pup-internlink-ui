import { completionCommand, completionData } from "../../lib/completionData";
import { resolveRole } from "../../server/identity";
import { limitedJson } from "../../server/limitedJson";

const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number, message: string) =>
  Response.json({ message }, { status, headers });
const unavailable = () =>
  fail(
    503,
    "Unable to confirm placement records. Reload to check the current record.",
  );
const denied = () =>
  fail(403, "You do not have access to this placement record.");
async function handle(request: Request, write: boolean) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  const student = actor.role === "Student",
    supervisor = actor.role === "Intern Supervisor";
  const adviser = actor.role === "Faculty Adviser";
  const coordinator = actor.role === "Coordinator";
  if (!(student || supervisor || adviser || coordinator) || (student && write))
    return denied();
  const enabled = adviser
    ? process.env.INTERNLINK_STUDENT_MODE === "synthetic"
    : (coordinator || supervisor) &&
      process.env.INTERNLINK_PARTNER_MODE === "synthetic";
  if (!write) {
    const { data, error } = await actor.admin.rpc("il_completion", {
      actor_id: actor.userId,
    });
    const parsed = completionData.safeParse(data);
    if (error || !parsed.success) return unavailable();
    if (
      parsed.data.placements.some((p) =>
        p.results.some((r) =>
          student
            ? p.status !== "completed"
            : adviser
              ? r.kind !== "adviser"
              : supervisor
                ? r.kind !== "company"
                : false,
        ),
      )
    )
      return unavailable();
    return Response.json({ ...parsed.data, enabled }, { headers });
  }
  if (!enabled) return fail(503, "Completion changes are disabled.");
  const raw = await limitedJson(request);
  if (raw instanceof Response) return raw;
  const parsed = completionCommand.safeParse(raw);
  if (!parsed.success)
    return fail(
      422,
      "Check the fields. Scores must be whole numbers from 1 to 100.",
    );
  const { requestId, ...command } = parsed.data;
  if (
    !(command.type === "evaluate"
      ? supervisor || adviser
      : command.type === "approve"
        ? supervisor
        : command.type === "complete"
          ? adviser
          : coordinator)
  )
    return denied();
  const { data, error } = await actor.admin.rpc("il_write_completion", {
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
        "This evaluation, certificate number or request is already recorded. Reload before continuing.",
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
        "Check dates, required documents, attendance and evaluation status.",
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
