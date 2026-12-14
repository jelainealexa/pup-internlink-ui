import { z } from "zod";
import { resolveRole } from "../../server/identity";
import { limitedJson } from "../../server/limitedJson";
import { partnerScope, loadPartners } from "../../server/partners";
import { partnerCommand, partnerConflict } from "../../lib/partnerData";
const send = (body: object, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (status: number, message: string) =>
  send({ saved: false, message }, status);
async function handle(request: Request, post: boolean) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  const own = await partnerScope(actor);
  if (own === false) return fail(403, "Access denied.");
  if (!post) return send(await loadPartners(actor, own));
  const raw = await limitedJson(request);
  if (raw instanceof Response) return raw;
  const parsed = z
    .strictObject({
      command: partnerCommand,
      save: z.boolean(),
      requestId: z.uuid(),
    })
    .safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(422, issue.path.slice(1).join(".") + " " + issue.message);
  }
  const { command: c, requestId, save } = parsed.data;
  if (!own && c.type === "posting.create")
    return fail(403, "Posting creation belongs to the company.");
  if (
    own &&
    (c.type === "company.create" ||
      c.companyId !== own ||
      c.type === "agreement.edit" ||
      (c.type === "staff.create" && c.role !== "supervisor"))
  )
    return fail(403, "Company or role outside your permissions.");
  if (own && c.type === "posting.reject")
    return fail(403, "The database requires a faculty reviewer for rejection.");
  if (save) {
    if (process.env.INTERNLINK_PARTNER_MODE !== "synthetic")
      return fail(503, "Partner writes disabled.");
    if (c.type === "staff.create" && !c.email.endsWith("@example.test"))
      return fail(422, "Use a synthetic @example.test supervisor address.");
    const { data, error } = await actor.admin.rpc("il_partner_write", {
      actor: actor.userId,
      request_id: requestId,
      cmd: c,
    });
    if (!error && Number.isSafeInteger(data) && data > 0)
      return send({ saved: true, id: data });
    if (error?.code === "42501")
      return fail(403, "Check company access and approval stage.");
    if (error?.code === "40001")
      return fail(409, "Record changed. Copy your changes and reload.");
    if (error?.code === "23505")
      return fail(409, "Name, email or request already registered.");
    if (error?.code === "23514")
      return fail(422, "Check MOA, approvals and active Intern Supervisors.");
    return fail(503, "Save could not be confirmed. Retry the same request.");
  }
  const d = await loadPartners(actor, own);
  const conflict = partnerConflict(d, c);
  if (conflict) return fail(409, conflict);
  if (
    c.type === "company.create" ||
    c.type === "company.edit" ||
    c.type === "staff.create"
  ) {
    const staff = c.type === "staff.create";
    for (const [column, value] of staff
      ? [["email", c.email]]
      : [
          ["company_name", c.name],
          ["contact_email", c.email],
        ]) {
      let q = actor.admin
        .from(staff ? "users" : "companies")
        .select(column)
        .ilike(column, value.replace(/[\\%_]/g, "\\$&"));
      if (c.type === "company.edit") q = q.neq("company_id", c.companyId);
      const match = await q.limit(1);
      if (match.error || !match.data) throw Error();
      if (match.data.length)
        return fail(409, "Name or email already registered.");
    }
  }
  return send({
    saved: false,
    fieldsValid: true,
    message: "Checks passed. Nothing saved.",
  });
}
async function route(request: Request, post: boolean) {
  try {
    return await handle(request, post);
  } catch {
    return fail(
      503,
      "Partner data unavailable. Reload to check the latest records.",
    );
  }
}
export function GET(request: Request) {
  return route(request, false);
}
export function POST(request: Request) {
  return route(request, true);
}
