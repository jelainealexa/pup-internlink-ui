import { resolveRole } from "../../../server/identity";
export async function GET(request: Request) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  if (actor.role !== "Coordinator") return new Response(null, { status: 403 });
  const { data, error, count } = await actor.admin
    .from("requirements")
    .select(
      "requirement_id,requirement_name,req_description,phase,is_mandatory,required_to_apply",
      { count: "exact" },
    )
    .order("requirement_id");
  if (error || !data || data.length !== count)
    return new Response(null, { status: 503 });
  return Response.json(data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
