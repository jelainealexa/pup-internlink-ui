import { placementList, placementCommand } from "../../lib/placementData";
import { resolveRole } from "../../server/identity";
import { limitedJson } from "../../server/limitedJson";

const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number, message: string) =>
  Response.json({ message }, { status, headers });
const unavailable = () =>
  fail(
    503,
    "Unable to confirm placement data. Reload to check the current status.",
  );
const denied = () => fail(403, "Only a Coordinator can manage placements.");
async function handle(request: Request, write: boolean) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  const school = actor.role === "Coordinator";
  const enabled = school && process.env.INTERNLINK_PARTNER_MODE === "synthetic";
  if (!write) {
    const { data, error } = await actor.admin.rpc("il_placements", {
      actor_id: actor.userId,
    });
    const parsed = placementList.safeParse(data);
    if (
      error ||
      !parsed.success ||
      parsed.data.coordinator !== school ||
      (!school &&
        (parsed.data.candidates.length ||
          parsed.data.placements.some((p) => p.reason !== null)))
    )
      return unavailable();
    return Response.json({ ...parsed.data, enabled }, { headers });
  }
  if (!school) return denied();
  if (!enabled) return fail(503, "Placement changes are disabled.");
  const raw = await limitedJson(request);
  if (raw instanceof Response) return raw;
  const parsed = placementCommand.safeParse(raw);
  if (!parsed.success)
    return fail(422, "Check the dates, required hours or termination reason.");
  const { requestId, ...command } = parsed.data;
  const { data, error } = await actor.admin.rpc("il_write_placement", {
    actor_id: actor.userId,
    request_id: requestId,
    command,
  });
  if (!error && Number.isSafeInteger(data) && data > 0)
    return Response.json({ saved: true, id: data }, { headers });
  if (error?.code === "42501") return denied();
  if (["40001", "23505", "P0001", "23503"].includes(error?.code ?? ""))
    return fail(
      409,
      "Eligibility or the placement changed. Keep a copy of your edits and reload before continuing.",
    );
  if (["23514", "22007", "22008"].includes(error?.code ?? ""))
    return fail(422, "Check the dates, hours or reason.");
  return unavailable();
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
