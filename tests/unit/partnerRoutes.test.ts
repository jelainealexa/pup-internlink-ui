import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { GET, POST } from "../../app/api/partners/route";
import {
  moa,
  partnerCommand,
  partnerConflict,
  type Partners,
} from "../../app/lib/partnerData";
const { resolveRole } = vi.hoisted(() => ({ resolveRole: vi.fn() }));
vi.mock("../../app/server/identity", () => ({ resolveRole }));
const version = "2026-12-13T10:00:00Z";
const company = {
  company_id: 1,
  company_name: "Synthetic",
  address: "Test",
  contact_email: "co@example.test",
  contact_no: null,
  moa_start: "2026-01-01",
  moa_end: "2026-12-31",
  is_active: true,
  moa_status: "Current",
  partnership_status: "Active",
};
const staff = {
  companyId: 1,
  type: "staff.create",
  firstName: "Example",
  lastName: "Test",
  phone: "+63 9123456789",
  email: "test@example.test",
  role: "supervisor",
  position: "Lead",
  department: "CS",
};
const rpc = vi.fn();
const mock = (role: string, rows = [company], count = rows.length) => {
  const from = vi.fn((table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      single: () => ({ data: { company_id: 1 } }),
      order: () =>
        ["companies", "v_company_partnership"].includes(table)
          ? { data: rows, count }
          : { data: [], count: 0 },
    };
    return query;
  });
  resolveRole.mockResolvedValue({ userId: 7, role, admin: { from, rpc } });
};
const request = (command: object, save = true) =>
  new Request("http://localhost/api/partners", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      command,
      save,
      requestId: "a447732e-00c7-44d7-9b7b-e3181df789c6",
    }),
  });
beforeEach(() => {
  mock("Company Supervisor");
  vi.stubEnv("INTERNLINK_PARTNER_MODE", "synthetic");
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});
it("allows coordinator reads and rejects unrelated roles, partial pages and foreign rows", async () => {
  mock("Coordinator");
  expect((await GET(request(staff))).status).toBe(200);
  mock("Intern Supervisor");
  expect((await GET(request(staff))).status).toBe(403);
  mock("Company Supervisor", [company], 2);
  expect((await GET(request(staff))).status).toBe(503);
  mock("Company Supervisor", [{ ...company, company_id: 2 }]);
  expect((await GET(request(staff))).status).toBe(503);
});
it("blocks role elevation, company changes and protected agreement fields", async () => {
  for (const cmd of [
    { ...staff, role: "company" },
    { ...staff, companyId: 2 },
    {
      type: "agreement.edit",
      companyId: 1,
      version,
      active: true,
      moaStart: "2026-01-01",
      moaEnd: "2027-01-01",
    },
  ])
    expect((await POST(request(cmd))).status).toBe(403);
  expect((await POST(request({ ...staff, approved: true }))).status).toBe(422);
  expect(rpc).not.toHaveBeenCalled();
});
it("checks the server flag, actor and idempotency key", async () => {
  vi.stubEnv("INTERNLINK_PARTNER_MODE", "");
  expect((await POST(request(staff))).status).toBe(503);
  expect(rpc).not.toHaveBeenCalled();
  vi.stubEnv("INTERNLINK_PARTNER_MODE", "synthetic");
  rpc
    .mockResolvedValueOnce({ data: 4 })
    .mockResolvedValueOnce({ error: { code: "40001" } });
  expect(await (await POST(request(staff))).json()).toEqual({
    saved: true,
    id: 4,
  });
  expect(rpc).toHaveBeenCalledWith("il_partner_write", {
    actor: 7,
    request_id: "a447732e-00c7-44d7-9b7b-e3181df789c6",
    cmd: staff,
  });
  expect((await POST(request(staff))).status).toBe(409);
});
it("validates MOA boundaries and inactive companies", () => {
  expect(moa(company, company.moa_start)).toBe("Current");
  expect(moa(company, company.moa_end)).toBe("Current");
  expect(moa(company, "2027-01-01")).toBe("Expired");
  expect(moa({ ...company, is_active: false }, company.moa_start)).toBe(
    "Inactive company",
  );
  expect(
    partnerCommand.safeParse({
      type: "agreement.edit",
      companyId: 1,
      version,
      active: true,
      moaStart: company.moa_end,
      moaEnd: company.moa_start,
    }).success,
  ).toBe(false);
});
it("validates posting stage, revision and assigned Intern Supervisor", () => {
  const d: Partners = {
    programs: [],
    own: 1,
    writes: true,
    today: "2026-11-01",
    companies: [company],
    staff: [],
    postings: [
      {
        opportunity_id: 1,
        company_id: 1,
        title: "Test",
        opp_status: "approved",
        slots: 2,
        supervisor_id: null,
        updated_at: version,
        reviewed_by: "C1",
        program_codes: ["IT"],
        available_slots: 2,
        accepted_count: 0,
        application_deadline: null,
      },
    ],
  };
  const ref = { postingId: 1, companyId: 1, version };
  expect(partnerConflict(d, { ...ref, type: "posting.activate" })).toMatch(
    /active Intern/,
  );
  expect(partnerConflict(d, { ...ref, type: "posting.approve" })).toMatch(
    /stage/,
  );
  expect(
    partnerConflict(d, {
      ...ref,
      version: "old",
      type: "posting.assign",
      supervisorId: 1,
    }),
  ).toMatch(/changed/);
  expect(
    partnerCommand.safeParse({
      ...ref,
      type: "posting.assign",
      staffIds: [1, 1],
    }).success,
  ).toBe(false);
});
it("only accepts unique program codes with a single posting supervisor", () => {
  const command = {
    type: "posting.create",
    companyId: 1,
    supervisorId: 2,
    title: "Intern",
    description: "Help",
    location: "Manila",
    slots: 2,
    hours: 300,
    deadline: "2027-04-01",
    mode: "onsite",
    skills: "Analysis",
    qualifications: "IT",
    responsibilities: "Review",
    programCodes: ["IT", "CS"],
  };
  expect(partnerCommand.safeParse(command).success).toBe(true);
  for (const programCodes of [[], ["IT", "IT"]])
    expect(partnerCommand.safeParse({ ...command, programCodes }).success).toBe(
      false,
    );
  expect(
    partnerCommand.safeParse({ ...command, staffIds: [2, 3] }).success,
  ).toBe(false);
});
