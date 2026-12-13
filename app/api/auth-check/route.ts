import { resolveRole } from "../../server/identity";
export async function POST(request: Request) {
  const role = await resolveRole(request);
  return role instanceof Response
    ? role
    : Response.json(
        { role: role.role },
        { headers: { "Cache-Control": "private, no-store" } },
      );
}
