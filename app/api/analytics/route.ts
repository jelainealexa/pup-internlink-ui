import { resolveRole } from "../../server/identity";
import {
  categorySchema,
  metricsSchema,
  reportSchema,
} from "../../lib/analytics";
const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number) => new Response(null, { headers, status });
export async function GET(request: Request) {
  try {
    const actor = await resolveRole(request);
    if (actor instanceof Response) return actor;
    const params = new URL(request.url).searchParams;
    const report = params.has("category");
    if (report && actor.role !== "Coordinator") return fail(403);
    const category = categorySchema.safeParse(params.get("category"));
    if (
      [...params.keys()].some((k) => k !== "category") ||
      (report && (!category.success || params.getAll("category").length !== 1))
    )
      return fail(400);
    const { data, error } = category.success
      ? await actor.admin.rpc("il_report", {
          actor_id: actor.userId,
          category: category.data,
        })
      : await actor.admin.rpc("il_dashboard", { actor_id: actor.userId });
    if (error) return fail(error.code === "42501" ? 403 : 503);
    if (category.success) {
      const parsed = reportSchema.safeParse(data);
      if (!parsed.success || parsed.data.category !== category.data)
        return fail(503);
      return Response.json(parsed.data, { headers });
    }
    const parsed = metricsSchema.safeParse(data);
    if (!parsed.success) return fail(503);
    return Response.json(parsed.data, { headers });
  } catch {
    return fail(503);
  }
}
