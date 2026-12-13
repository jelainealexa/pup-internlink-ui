import { resolveRole, canDecide } from "../../server/identity";
import { preflight } from "../../server/preflight";

export async function POST(request: Request) {
  const role = await resolveRole(request);
  if (role instanceof Response) return role;
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    return new Response(null, { status: 415 });
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  let raw: unknown;
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let bytes = 0,
      body = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 65536) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      body += decoder.decode(value, { stream: true });
    }
    raw = JSON.parse(body + decoder.decode());
  } catch {
    return new Response(null, { status: 400 });
  }
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Manila",
  }).format(new Date());
  const result = preflight(raw, role.role, today);
  if (
    result.status === 200 &&
    raw &&
    typeof raw === "object" &&
    "type" in raw &&
    raw.type === "application.decide" &&
    "id" in raw &&
    typeof raw.id === "string"
  ) {
    if (!(await canDecide(role, raw.id.trim())))
      return new Response(null, { status: 403 });
  }
  const response =
    result.status === 200
      ? { fieldsValid: true, mappingGaps: result.gaps }
      : result.status === 422
        ? { issues: result.issues }
        : { error: "Forbidden" };
  return Response.json(
    { ...response, saved: false, scope: "fields-and-role-only" },
    {
      status: result.status,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
