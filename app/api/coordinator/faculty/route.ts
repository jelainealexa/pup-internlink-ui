import { resolveRole } from "../../../server/identity";
import { facultyDirectory } from "../../../lib/facultyDirectory";
export async function GET(request: Request) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  if (actor.role !== "Coordinator") return new Response(null, { status: 403 });
  const { data, error, count } = await actor.admin
    .from("faculties")
    .select(
      "faculty_no,department_code,is_coordinator,users!inner(first_name,last_name,email,account_status,user_role,updated_at)",
      { count: "exact" },
    )
    .eq("is_coordinator", false)
    .eq("users.user_role", "faculty")
    .order("faculty_no");
  const parsed = facultyDirectory.safeParse(data);
  if (error || !parsed.success || parsed.data.length !== count)
    return new Response(null, { status: 503 });
  return Response.json(parsed.data, {
    headers: {
      "Cache-Control": "private, no-store",
      "X-Faculty-Writes":
        process.env.INTERNLINK_FACULTY_WRITES === "enabled"
          ? "enabled"
          : "disabled",
    },
  });
}
