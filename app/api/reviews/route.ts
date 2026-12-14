import { fileQuery, reviewCommand, reviewRows } from "../../lib/reviews";
import { resolveRole } from "../../server/identity";
import { limitedJson } from "../../server/limitedJson";

const headers = { "Cache-Control": "private, no-store" };
const reply = (status: number, message: string) =>
  Response.json({ message }, { status, headers });
const denied = () => reply(403, "You do not have access to this review.");
const unavailable = () =>
  reply(
    503,
    "Unable to confirm the result. Reload to check the current status.",
  );

async function handle(request: Request, write: boolean) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  const kind =
    actor.role === "Faculty Adviser"
      ? "requirement"
      : actor.role === "Company Supervisor"
        ? "application"
        : null;
  if (!kind) return denied();
  const enabled =
    kind === "requirement"
      ? process.env.INTERNLINK_STUDENT_MODE === "synthetic"
      : process.env.INTERNLINK_PARTNER_MODE === "synthetic";
  const db = actor.admin;
  if (!write) {
    const query = new URL(request.url).searchParams;
    if (query.size) {
      if (kind !== "requirement") return denied();
      const file = fileQuery.safeParse(Object.fromEntries(query));
      if (!file.success || query.size !== 2)
        return reply(422, "Invalid document request.");
      const { data: key, error } = await db.rpc("il_review_file", {
        actor_id: actor.userId,
        submission: file.data.id,
        revision: file.data.version,
      });
      if (error) return unavailable();
      if (
        typeof key !== "string" ||
        !/^students\/\d+\/\d+\/[0-9a-f-]{36}-[0-9a-f]{64}\.(txt|pdf|jpg|png)$/.test(
          key,
        )
      )
        return denied();
      const download = await db.storage.from("requirements").download(key);
      if (download.error || !download.data)
        return reply(503, "Document unavailable. Reload the review.");
      return new Response(download.data, {
        headers: {
          ...headers,
          "X-Content-Type-Options": "nosniff",
          "Content-Type": "application/octet-stream",
          "Content-Disposition":
            'attachment; filename="requirement-' +
            file.data.id +
            "." +
            key.split(".").pop() +
            '"',
        },
      });
    }
    if (kind === "application") {
      const staff = await db
        .from("company_staff")
        .select("staff_id")
        .eq("user_id", actor.userId)
        .eq("user_role", "company")
        .maybeSingle();
      if (staff.error) return unavailable();
      if (!staff.data)
        return reply(
          403,
          "No company is linked to this account. Contact your coordinator.",
        );
    }
    const { data, error } = await db.rpc("il_reviews", {
      actor_id: actor.userId,
      review_kind: kind,
    });
    const rows = reviewRows.safeParse(data);
    if (error || !rows.success || rows.data.some((r) => r.kind !== kind))
      return unavailable();
    return Response.json({ rows: rows.data, enabled }, { headers });
  }
  if (!enabled) return reply(503, "Review decisions are disabled.");
  const raw = await limitedJson(request);
  if (raw instanceof Response) return raw;
  const parsed = reviewCommand.safeParse(raw);
  if (!parsed.success)
    return reply(422, "Check the decision and give a reason for rejection.");
  const { requestId, ...command } = parsed.data;
  if (command.kind !== kind) return denied();
  const { data, error } = await db.rpc("il_decide_review", {
    actor_id: actor.userId,
    request_id: requestId,
    command,
  });
  if (!error && data === true)
    return Response.json({ saved: true }, { headers });
  switch (error?.code) {
    case "42501":
      return denied();
    case "IL002":
      return reply(
        409,
        "All mandatory Before Internship documents need approval before acceptance.",
      );
    case "IL001":
      return reply(409, "No internship slots remain.");
    case "23514":
      return reply(
        409,
        "Check the student, supervisor, posting and partnership status.",
      );
    case "23505":
    case "40001":
    case "P0001":
      return reply(
        409,
        "The review or available capacity changed. Reload before deciding.",
      );
    default:
      return unavailable();
  }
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
