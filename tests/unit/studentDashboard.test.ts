import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { GET, POST } from "../../app/api/student-dashboard/route";
const { resolveRole } = vi.hoisted(() => ({ resolveRole: vi.fn() }));
vi.mock("../../app/server/identity", () => ({ resolveRole }));
const rpc = vi.fn(),
  upload = vi.fn(),
  maybeSingle = vi.fn();
const query = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  maybeSingle,
};
const download = vi.fn();
const admin = {
  rpc,
  from: () => query,
  storage: { from: () => ({ upload, download }) },
};
const requestId = "0e911c01-e79d-4fb8-85ff-04e391007577";
const application = {
  type: "apply",
  id: 7,
  requestId,
  version: "2026-12-10T10:00:00Z",
};
const url = "http://localhost/api/student-dashboard";
const request = (body: object) =>
  new Request(url, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
const file = (body: string, mime = "text/plain") =>
  new Request(url, {
    method: "POST",
    body,
    headers: {
      "Content-Type": mime,
      "Idempotency-Key": requestId,
      "X-Requirement": "9",
    },
  });
beforeEach(() => {
  vi.stubEnv("INTERNLINK_STUDENT_MODE", "synthetic");
  resolveRole.mockResolvedValue({ role: "Student", userId: 5, admin });
  rpc.mockResolvedValue({ data: 27 });
  upload.mockResolvedValue({ error: null });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("downloads only the current student's own submitted requirement", async () => {
  const data = {
    profile: {
      number: "2099-00000-MN-0",
      first: "Mira",
      last: "Santos",
      program: "BSIT",
      section: "A",
      email: "test@example.test",
      year: 4,
      contact: null,
      adviser: null,
    },
    requirements: [
      {
        id: 9,
        name: "Resume",
        description: null,
        phase: "before",
        mandatory: true,
        gate: true,
        status: "pending",
        date: null,
        remarks: null,
        version: null,
      },
    ],
    opportunities: [],
    applications: [],
  };
  rpc.mockResolvedValue({ data });
  const get = () => GET(new Request(url + "?document=9"));
  const key = "/9/" + requestId + "-" + "a".repeat(64) + ".txt";
  maybeSingle
    .mockResolvedValueOnce({ data: { file_path: "students/7" + key } })
    .mockResolvedValueOnce({ data: { file_path: "students/5" + key } });
  expect((await get()).status).toBe(404);
  expect(download).not.toHaveBeenCalled();
  download.mockResolvedValueOnce({ data: new Blob(["document"]) });
  const res = await get();
  expect(await res.text()).toBe("document");
  expect(query.eq).toHaveBeenCalledWith("student_no", data.profile.number);
  expect(res.headers.get("cache-control")).toContain("no-store");
});
it("rejects other roles and injected ownership before querying", async () => {
  resolveRole
    .mockResolvedValueOnce({ role: "Coordinator", admin })
    .mockResolvedValueOnce({ role: "Faculty Adviser", admin });
  expect((await GET(new Request(url))).status).toBe(403);
  expect((await POST(request(application))).status).toBe(403);
  expect((await POST(request({ ...application, actor_id: 1 }))).status).toBe(
    422,
  );
  expect(rpc).not.toHaveBeenCalled();
});
it("uses the session for reads, strips private data and distinguishes missing enrollment", async () => {
  rpc.mockResolvedValueOnce({ data: null }).mockResolvedValueOnce({
    data: {
      profile: {
        number: "2099-00000-MN-0",
        first: "Test",
        last: "Student",
        program: "BSIT",
        section: "A",
        email: "test@example.test",
        year: 4,
        contact: null,
        adviser: null,
        user_id: 99,
      },
      applications: [],
      requirements: [],
      opportunities: [],
      file_path: "private",
    },
  });
  expect((await GET(new Request(url))).status).toBe(404);
  const res = await GET(new Request(url + "?actor_id=99"));
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect(await res.text()).not.toMatch(/private|user_id/);
  expect(rpc).toHaveBeenCalledWith("il_student_dashboard", { actor_id: 5 });
});
it("binds an application to its version and reports conflicts", async () => {
  expect((await POST(request(application))).status).toBe(200);
  expect(rpc).toHaveBeenCalledWith("il_student_action", {
    actor_id: 5,
    request_id: requestId,
    command: { type: "apply", id: 7, version: application.version },
  });
  rpc.mockResolvedValueOnce({ error: { code: "40001" } });
  expect((await POST(request(application))).status).toBe(409);
});
it("refuses invalid files, disabled writes and overwriting accepted work", async () => {
  expect((await POST(file("fake", "application/pdf"))).status).toBe(422);
  expect((await POST(file("a".repeat(5 * 1024 * 1024 + 1)))).status).toBe(413);
  maybeSingle
    .mockResolvedValueOnce({ data: { student_no: "n" } })
    .mockResolvedValueOnce({ data: { requirement_id: 9 } })
    .mockResolvedValueOnce({
      data: { submission_status: "accepted", file_path: "old" },
    });
  expect((await POST(file("text"))).status).toBe(409);
  vi.stubEnv("INTERNLINK_STUDENT_MODE", "");
  expect((await POST(request(application))).status).toBe(503);
  expect(upload).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
});
it("uploads to a server-generated content-bound path without overwrite", async () => {
  maybeSingle
    .mockResolvedValueOnce({ data: { student_no: "n" } })
    .mockResolvedValueOnce({ data: { requirement_id: 9 } })
    .mockResolvedValueOnce({ data: null });
  expect((await POST(file("Synthetic proof"))).status).toBe(200);
  const key = upload.mock.calls[0][0];
  expect(key).toMatch(
    new RegExp("^students/5/9/" + requestId + "-[0-9a-f]{64}[.]txt$"),
  );
  expect(upload.mock.calls[0][2].upsert).toBe(false);
  expect(rpc.mock.calls[0][1].command.object).toBe(key);
});
