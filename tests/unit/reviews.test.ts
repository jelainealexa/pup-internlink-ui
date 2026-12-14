import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "../../app/api/reviews/route";
const { resolveRole } = vi.hoisted(() => ({ resolveRole: vi.fn() }));
vi.mock("../../app/server/identity", () => ({ resolveRole }));
const rpc = vi.fn(),
  download = vi.fn();
const admin = { rpc, storage: { from: () => ({ download }) } };
const version = "a".repeat(64),
  requestId = "0e911c01-e79d-4fb8-85ff-04e391007577";
const command = {
  kind: "requirement",
  id: 5,
  decision: "rejected",
  reason: "Unreadable",
  version,
  requestId,
};
const base = "http://localhost/api/reviews";
const request = (body: object) =>
  new Request(base, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const file = () => new Request(base + "?id=5&version=" + version);
beforeEach(() => {
  vi.stubEnv("INTERNLINK_STUDENT_MODE", "synthetic");
  vi.stubEnv("INTERNLINK_PARTNER_MODE", "synthetic");
  resolveRole.mockResolvedValue({ userId: 12, role: "Faculty Adviser", admin });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
it("rejects other roles, mismatched queues and actor overrides", async () => {
  for (const role of ["Student", "Coordinator", "Intern Supervisor"]) {
    resolveRole.mockResolvedValueOnce({ role, admin });
    expect((await GET(new Request(base))).status).toBe(403);
  }
  expect(
    (await POST(request({ ...command, kind: "application" }))).status,
  ).toBe(403);
  expect((await POST(request({ ...command, actor_id: 99 }))).status).toBe(422);
  expect((await POST(request({ ...command, reason: "   " }))).status).toBe(422);
  expect(rpc).not.toHaveBeenCalled();
});
it("binds decisions to the verified user and original version", async () => {
  rpc
    .mockResolvedValueOnce({ data: true })
    .mockResolvedValueOnce({ error: { code: "40001" } });
  expect(await (await POST(request(command))).json()).toEqual({ saved: true });
  expect(rpc).toHaveBeenCalledWith("il_decide_review", {
    actor_id: 12,
    request_id: requestId,
    command: {
      kind: "requirement",
      id: 5,
      version,
      decision: "rejected",
      reason: "Unreadable",
    },
  });
  expect((await POST(request(command))).status).toBe(409);
});
it("preserves the company gate and never grants company document access", async () => {
  resolveRole.mockResolvedValue({
    role: "Company Supervisor",
    userId: 99,
    admin,
  });
  expect((await GET(file())).status).toBe(403);
  rpc.mockResolvedValueOnce({ error: { code: "IL002" } });
  const result = await POST(
    request({
      ...command,
      kind: "application",
      decision: "accepted",
      reason: "",
    }),
  );
  expect(result.status).toBe(409);
  expect((await result.json()).message).toMatch(/mandatory/);
  vi.stubEnv("INTERNLINK_PARTNER_MODE", "");
  expect(
    (await POST(request({ ...command, kind: "application" }))).status,
  ).toBe(503);
  expect(rpc).toHaveBeenCalledTimes(1);
});
it("streams only the authorized version as a private attachment", async () => {
  rpc
    .mockResolvedValueOnce({ data: null })
    .mockResolvedValueOnce({ data: "../other" })
    .mockResolvedValueOnce({
      data: "students/6/1/" + requestId + "-" + version + ".txt",
    });
  expect((await GET(file())).status).toBe(403);
  expect((await GET(file())).status).toBe(403);
  expect(download).not.toHaveBeenCalled();
  download.mockResolvedValueOnce({ data: new Blob(["sample"]) });
  const result = await GET(file());
  expect(rpc).toHaveBeenCalledWith("il_review_file", {
    actor_id: 12,
    submission: 5,
    revision: version,
  });
  expect(result.headers.get("cache-control")).toContain("no-store");
  expect(result.headers.get("content-disposition")).toContain("attachment");
  expect(await result.text()).toBe("sample");
});
it("strips storage paths from the queue and rejects malformed results", async () => {
  rpc
    .mockResolvedValueOnce({
      data: [
        {
          kind: "requirement",
          id: 5,
          version,
          student: "Test",
          number: "2099-00001-MN-0",
          program: "BSIT",
          title: "Resume",
          context: "before",
          submitted: "2026-12-01",
          status: "pending",
          remarks: null,
          decided: null,
          object_key: "private",
        },
      ],
    })
    .mockResolvedValueOnce({ data: [{}] });
  const response = await GET(new Request(base));
  expect(response.status).toBe(200);
  expect(await response.text()).not.toContain("private");
  expect((await GET(new Request(base))).status).toBe(503);
});
