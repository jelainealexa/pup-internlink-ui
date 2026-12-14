import { z } from "zod";
import { resolveRole } from "../../../server/identity";
import { facultyDraft } from "../../../server/facultyValidation";
import { sectionList, sectionKey } from "../../../lib/facultyDirectory";
const envelope = z.strictObject({
  requestId: z.uuid(),
  command: z.union([
    facultyDraft,
    sectionKey.extend({
      revision: z.union([sectionKey.shape.revision, z.literal("new")]),
      type: z.literal("faculty.assign-section"),
      facultyNumber: z.string().trim().min(1).max(12),
    }),
  ]),
  expected: z
    .strictObject({
      updatedAt: z.iso.datetime({ offset: true }),
      oldDepartment: z.string().min(1).max(10),
    })
    .optional(),
});
const reply = (status: number, message: string) =>
  Response.json(
    { saved: status === 200, message },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
async function coordinator(request: Request) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  if (actor.role !== "Coordinator")
    return reply(403, "Coordinator access required.");
  if (process.env.INTERNLINK_FACULTY_WRITES !== "enabled")
    return reply(503, "Faculty writes are disabled.");
  return actor;
}
export async function GET(request: Request) {
  const actor = await coordinator(request);
  if (actor instanceof Response) return actor;
  const { data, error, count } = await actor.admin.rpc(
    "il_sections",
    {},
    { count: "exact" },
  );
  const rows = sectionList.safeParse(data);
  if (error || !rows.success || rows.data.length !== count)
    return reply(503, "Sections unavailable.");
  return Response.json(rows.data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
export async function POST(request: Request) {
  const actor = await coordinator(request);
  if (actor instanceof Response) return actor;
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    return reply(415, "JSON required.");
  const reader = request.body?.getReader();
  if (!reader) return reply(400, "Missing body.");
  let raw: unknown;
  try {
    let bytes = 0,
      body = "";
    const decoder = new TextDecoder("utf-8", { fatal: true });
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 8192) {
        await reader.cancel();
        return reply(413, "Request too large.");
      }
      body += decoder.decode(value, { stream: true });
    }
    raw = JSON.parse(body + decoder.decode());
  } catch {
    return reply(400, "Invalid JSON.");
  }
  const parsed = envelope.safeParse(raw);
  if (!parsed.success)
    return reply(422, "Check the required fields and their lengths.");
  const { command, expected, requestId } = parsed.data;
  if (
    Boolean(command.type === "faculty.save" && command.id) !== Boolean(expected)
  )
    return reply(422, "Reload the original faculty record.");
  const { data, error } = await actor.admin.rpc("il_faculty_write", {
    actor_id: actor.userId,
    request_id: requestId,
    payload: { ...command, ...expected },
  });
  if (!error && data === true) return reply(200, "Saved.");
  switch (error?.code) {
    case "42501":
      return reply(403, "Coordinator access required.");
    case "IL001":
      return reply(
        409,
        "Resolve conflicting active placements before changing this section.",
      );
    case "40001":
      return reply(
        409,
        "This record changed. Copy your edits and reload before trying again.",
      );
    case "23505":
      return reply(409, "Faculty number, email or request already registered.");
    case "23503":
    case "23514":
      return reply(
        422,
        "Check department and adviser eligibility. Linked email and status changes require a separate access workflow.",
      );
    default:
      return reply(
        503,
        "Save could not be confirmed. Retry the same request or reload to check.",
      );
  }
}
