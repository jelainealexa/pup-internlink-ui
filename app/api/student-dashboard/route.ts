import { createHash } from "node:crypto";
import {
  dashboard,
  studentAction,
  maxUpload,
} from "../../lib/studentDashboard";
import { resolveRole } from "../../server/identity";
import { limitedJson } from "../../server/limitedJson";

const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number, message: string) =>
  Response.json({ message }, { status, headers });
const unavailable = () =>
  fail(503, "Unable to confirm the result. Reload to check your records.");
async function student(request: Request) {
  const actor = await resolveRole(request);
  if (actor instanceof Response) return actor;
  return actor.role === "Student"
    ? actor
    : fail(403, "Student access required.");
}

export async function GET(request: Request) {
  const actor = await student(request);
  if (actor instanceof Response) return actor;
  try {
    const { data, error } = await actor.admin.rpc("il_student_dashboard", {
      actor_id: actor.userId,
    });
    if (error) return unavailable();
    if (data === null)
      return fail(
        404,
        "Your sign-in is active, but no enrollment is linked. Contact your Faculty Adviser.",
      );
    const result = dashboard.safeParse(data);
    if (!result.success) return unavailable();
    const params = new URL(request.url).searchParams;
    if (params.has("document")) {
      const id = params.get("document");
      if (params.size !== 1 || !id || !/^[1-9]\d{0,9}$/.test(id))
        return fail(422, "Choose a submitted document.");
      const item = result.data.requirements.find((r) => r.id === Number(id));
      if (!item?.status) return fail(404, "Submission unavailable.");
      const file = await actor.admin
        .from("student_submissions")
        .select("file_path")
        .eq("student_no", result.data.profile.number)
        .eq("requirement_id", item.id)
        .maybeSingle();
      if (file.error) return unavailable();
      const key = file.data?.file_path;
      if (
        typeof key !== "string" ||
        !key.startsWith("students/" + actor.userId + "/" + item.id + "/") ||
        !/^students\/\d+\/\d+\/[0-9a-f-]{36}-[a-f0-9]{64}\.(txt|pdf|jpg|png)$/.test(
          key,
        )
      )
        return fail(404, "Submission unavailable.");
      const download = await actor.admin.storage
        .from("requirements")
        .download(key);
      if (download.error || !download.data) return unavailable();
      return new Response(download.data, {
        headers: {
          ...headers,
          "Content-Type": "application/octet-stream",
          "X-Content-Type-Options": "nosniff",
          "Content-Disposition":
            'attachment; filename="requirement-' +
            item.id +
            "." +
            key.split(".").pop() +
            '"',
        },
      });
    }
    return Response.json(result.data, { headers });
  } catch {
    return unavailable();
  }
}

function fileType(bytes: Buffer, mime: string) {
  if (mime === "application/pdf" && bytes.subarray(0, 5).toString() === "%PDF-")
    return "pdf";
  if (
    mime === "image/png" &&
    bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
  )
    return "png";
  if (
    mime === "image/jpeg" &&
    bytes.subarray(0, 3).toString("hex") === "ffd8ff"
  )
    return "jpg";
  if (mime === "text/plain" && !bytes.includes(0)) {
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return "txt";
    } catch {
      return null;
    }
  }
  return null;
}

export async function POST(request: Request) {
  const actor = await student(request);
  if (actor instanceof Response) return actor;
  if (process.env.INTERNLINK_STUDENT_MODE !== "synthetic")
    return fail(503, "Student writes are disabled.");
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return fail(403, "Access denied.");
  const mime = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  const upload = mime !== "application/json";
  const raw = upload
    ? {
        type: "submit",
        id: Number(request.headers.get("x-requirement")),
        version: request.headers.get("x-version"),
        requestId: request.headers.get("idempotency-key"),
      }
    : await limitedJson(request);
  if (raw instanceof Response) return raw;
  const parsed = studentAction.safeParse(raw);
  if (!parsed.success || upload !== (parsed.data.type === "submit"))
    return fail(422, "Check the selected record and reload.");
  const { requestId, ...cmd } = parsed.data;
  try {
    let object: string | undefined;
    if (upload) {
      const reader = request.body?.getReader();
      if (!reader || !mime) return fail(422, "Choose a file.");
      const chunks: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > maxUpload) {
          await reader.cancel();
          return fail(413, "Choose a file up to 5 MB.");
        }
        chunks.push(value);
      }
      const bytes = Buffer.concat(chunks);
      const extension = size && fileType(bytes, mime);
      if (!extension)
        return fail(422, "Choose a nonempty TXT, PDF, PNG or JPEG.");
      const { data: profile, error: lookup } = await actor.admin
        .from("students")
        .select("student_no")
        .eq("user_id", actor.userId)
        .maybeSingle();
      if (lookup) return unavailable();
      if (!profile) return fail(403, "Enrollment required.");
      const requirement = await actor.admin
        .from("requirements")
        .select("requirement_id")
        .eq("requirement_id", cmd.id)
        .maybeSingle();
      if (requirement.error) return unavailable();
      if (!requirement.data) return fail(404, "Requirement unavailable.");
      const prior = await actor.admin
        .from("student_submissions")
        .select("submission_status,updated_at,file_path")
        .eq("student_no", profile.student_no)
        .eq("requirement_id", cmd.id)
        .maybeSingle();
      if (prior.error) return unavailable();
      const digest = createHash("sha256").update(bytes).digest("hex");
      object =
        "students/" +
        actor.userId +
        "/" +
        cmd.id +
        "/" +
        requestId +
        "-" +
        digest +
        "." +
        extension;
      if (
        prior.data?.file_path !== object &&
        (prior.data
          ? prior.data.submission_status !== "rejected" ||
            !cmd.version ||
            Date.parse(prior.data.updated_at) !== Date.parse(cmd.version)
          : cmd.version !== null)
      )
        return fail(
          409,
          "Reload before submitting. Only missing or rejected requirements can be uploaded.",
        );
      const { error } = await actor.admin.storage
        .from("requirements")
        .upload(object, bytes, { contentType: mime, upsert: false });
      if (
        error &&
        !("statusCode" in error && String(error.statusCode) === "409")
      )
        return unavailable();
    }
    const result = await actor.admin.rpc("il_student_action", {
      actor_id: actor.userId,
      request_id: requestId,
      command: object ? { ...cmd, object } : cmd,
    });
    if (!result.error && Number.isSafeInteger(result.data) && result.data > 0)
      return Response.json({ saved: true, id: result.data }, { headers });
    const code = result.error?.code;
    if (code === "42501") return fail(403, "Check your enrollment.");
    if (code && ["23505", "23503", "23514", "40001", "P0001"].includes(code))
      return fail(
        409,
        "The record or your eligibility changed. Reload and check your requirements and applications.",
      );
    return unavailable();
  } catch {
    return unavailable();
  }
}
