import { resolveRole } from "../../server/identity";
import { limitedJson } from "../../server/limitedJson";
import { accountData, settingsCommand } from "../../lib/accountData";
const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number) => new Response(null, { status, headers });
async function handle(request: Request, write: boolean) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  if (new URL(request.url).search) return fail(400);
  const enabled =
    (actor.role === "Student" || actor.role === "Faculty Adviser"
      ? process.env.INTERNLINK_STUDENT_MODE
      : process.env.INTERNLINK_PARTNER_MODE) === "synthetic";
  if (!write) {
    const { data, error } = await actor.admin.rpc("il_account", {
      actor_id: actor.userId,
    });
    const checked = accountData.safeParse(data);
    if (
      error ||
      !checked.success ||
      (actor.role !== "Intern Supervisor" && checked.data.assignments.length)
    )
      return fail(503);
    return Response.json({ ...checked.data, enabled }, { headers });
  }
  if (!enabled) return fail(403);
  const raw = await limitedJson(request);
  if (raw instanceof Response) return raw;
  const input = settingsCommand.safeParse(raw);
  if (!input.success) return fail(422);
  const { requestId, ...command } = input.data;
  const { data, error } = await actor.admin.rpc("il_save_account", {
    actor_id: actor.userId,
    request_id: requestId,
    command,
  });
  if (!error && data === true)
    return Response.json({ saved: true }, { headers });
  if (error?.code === "42501") return fail(403);
  if (["40001", "23505"].includes(error?.code ?? "")) return fail(409);
  if (error?.code === "23514") return fail(422);
  return fail(503);
}
export async function GET(request: Request) {
  try {
    return await handle(request, false);
  } catch {
    return fail(503);
  }
}
export async function POST(request: Request) {
  try {
    return await handle(request, true);
  } catch {
    return fail(503);
  }
}
