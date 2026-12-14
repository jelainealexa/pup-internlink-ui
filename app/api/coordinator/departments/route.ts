import { resolveRole } from "../../../server/identity";
import { departments } from "../../../lib/facultyDirectory";
export async function GET(request: Request) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  if (actor.role !== "Coordinator") return new Response(null, { status: 403 });
  const result = await actor.admin
    .from("departments")
    .select("department_code,department_name", { count: "exact" })
    .order("department_name");
  const rows = departments.safeParse(result.data);
  if (result.error || !rows.success || rows.data.length !== result.count)
    return new Response(null, { status: 503 });
  return Response.json(rows.data, {
    headers: {
      "Cache-Control": "private, no-store",
      "X-Faculty-Writes":
        process.env.INTERNLINK_FACULTY_WRITES === "enabled"
          ? "enabled"
          : "disabled",
    },
  });
}
