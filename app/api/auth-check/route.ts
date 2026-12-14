import { resolveRole } from "../../server/identity";
export async function POST(request: Request) {
  const role = await resolveRole(request);
  return role instanceof Response
    ? role
    : Response.json(
        { role: role.role, displayName: role.displayName },
        { headers: { "Cache-Control": "private, no-store" } },
      );
}
