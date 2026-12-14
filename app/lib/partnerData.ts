import { z } from "zod";
const id = z.int().positive().max(2147483647);
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((x) => !x.includes("\0"));
const email = z.string().trim().toLowerCase().pipe(z.email().max(150));
const phone = z
  .string()
  .trim()
  .regex(/^[+\d() .-]{5,20}$/)
  .refine((s) => s.replace(/\D/g, "").length >= 5);
const company = {
  name: text(150),
  address: text(200),
  email: email.refine((s) => s.length <= 100),
  phone,
};
const agreement = {
  moaStart: z.iso.date(),
  moaEnd: z.iso.date(),
  active: z.boolean(),
};
const ref = { companyId: id, version: text(1200) };
const posting = {
  companyId: id,
  postingId: id,
  version: z.iso.datetime({ offset: true }),
};
export const partnerCommand = z
  .discriminatedUnion("type", [
    z.strictObject({
      type: z.literal("company.create"),
      ...company,
      ...agreement,
    }),
    z.strictObject({ type: z.literal("company.edit"), ...ref, ...company }),
    z.strictObject({ type: z.literal("agreement.edit"), ...ref, ...agreement }),
    z.strictObject({
      type: z.literal("staff.create"),
      companyId: id,
      role: z.enum(["company", "supervisor"]),
      firstName: text(100),
      lastName: text(100),
      email,
      phone,
      position: text(100),
      department: text(100),
    }),
    z.strictObject({
      type: z.literal("posting.create"),
      companyId: id,
      title: text(100),
      description: text(2000),
      supervisorId: id,
      programCodes: z
        .array(text(10))
        .min(1)
        .max(100)
        .refine((a) => new Set(a).size === a.length),
      qualifications: text(800),
      skills: text(800),
      responsibilities: text(800),
      location: text(150),
      mode: z.enum(["onsite", "hybrid", "remote"]),
      slots: id.max(10000),
      hours: id.max(10000),
      deadline: z.iso.date(),
    }),
    z.strictObject({
      type: z.literal("posting.assign"),
      ...posting,
      supervisorId: id,
    }),
    z.strictObject({
      type: z.literal("posting.reject"),
      ...posting,
      remarks: text(2000),
    }),
    z.strictObject({
      type: z.enum([
        "posting.approve",
        "posting.activate",
        "posting.deactivate",
      ]),
      ...posting,
    }),
  ])
  .refine((c) => !("moaEnd" in c) || c.moaStart < c.moaEnd, {
    message: "MOA end must be after its start.",
    path: ["moaEnd"],
  });
export type PartnerCommand = z.infer<typeof partnerCommand>;
const companyRow = z.object({
  company_id: id,
  company_name: z.string(),
  contact_email: z.string(),
  contact_no: z.string().nullable(),
  address: z.string(),
  moa_start: z.iso.date(),
  moa_end: z.iso.date(),
  is_active: z.boolean(),
  moa_status: z.string().nullable(),
  partnership_status: z.string().nullable(),
});
const postingRow = z.object({
  opportunity_id: id,
  company_id: id,
  title: z.string(),
  slots: id,
  opp_status: z.string(),
  supervisor_id: id.nullable(),
  updated_at: z.iso.datetime({ offset: true }),
  reviewed_by: z.string().nullable(),
  application_deadline: z.iso.date().nullable(),
  available_slots: z.int(),
  accepted_count: z.int(),
  program_codes: z.array(z.string()).nullable(),
});
export const partnerData = z.object({
  programs: z.array(
    z.object({ program_code: text(10), program_name: text(150) }),
  ),
  companies: z.array(companyRow),
  postings: z.array(postingRow),
  staff: z.array(
    z.object({
      staff_id: id,
      company_id: id,
      user_role: z.enum(["company", "supervisor"]),
      company_position: z.string(),
      company_department: z.string(),
      first_name: z.string(),
      last_name: z.string(),
      email: z.string(),
      account_status: z.string(),
      available: z.boolean(),
    }),
  ),
  own: id.nullable(),
  writes: z.boolean(),
  today: z.iso.date(),
});
export type Partners = z.infer<typeof partnerData>;
export function companyVersion(c: Partners["companies"][number]) {
  return JSON.stringify([
    c.company_name,
    c.address,
    c.contact_email,
    c.contact_no,
    c.moa_start,
    c.moa_end,
    c.is_active,
  ]);
}
export function moa(c: Partners["companies"][number], today: string) {
  if (!c.is_active) return "Inactive company";
  if (c.moa_start > c.moa_end) return "Invalid agreement";
  if (today < c.moa_start) return "Not yet effective";
  if (today > c.moa_end) return "Expired";
  return "Current";
}
export function partnerConflict(d: Partners, c: PartnerCommand) {
  if (c.type === "company.create" || c.type === "company.edit") {
    if (
      d.companies.some(
        (r) =>
          !(c.type === "company.edit" && r.company_id === c.companyId) &&
          (r.company_name.trim().toLowerCase() === c.name.toLowerCase() ||
            r.contact_email.trim().toLowerCase() === c.email),
      )
    )
      return "Company name or email already registered.";
  }
  if (c.type === "company.create") return;
  const company = d.companies.find((x) => x.company_id === c.companyId);
  if (!company) return "Company unavailable.";
  const eligible = (id: number) =>
    d.staff.some(
      (s) =>
        s.company_id === c.companyId &&
        s.staff_id === id &&
        s.user_role === "supervisor" &&
        s.available,
    );
  if (c.type === "posting.create") {
    if (!d.own) return "Only the company can create a posting.";
    if (!eligible(c.supervisorId))
      return "Select an active Intern Supervisor from this company.";
    if (
      !c.programCodes.every((code) =>
        d.programs.some((p) => p.program_code === code),
      )
    )
      return "Select registered program codes.";
    return;
  }
  if (!("postingId" in c)) {
    if ("version" in c && c.version !== companyVersion(company))
      return "Company changed. Reload before trying again.";
    return;
  }
  const p = d.postings.find(
    (x) => x.opportunity_id === c.postingId && x.company_id === c.companyId,
  );
  if (!p || c.version !== p.updated_at)
    return "Posting changed. Reload before trying again.";
  if (c.type === "posting.assign") {
    if (!eligible(c.supervisorId))
      return "Select an active Intern Supervisor from this company.";
  } else if (c.type === "posting.activate") {
    if (!["approved", "deactivated"].includes(p.opp_status) || !p.reviewed_by)
      return "Both approvals are required.";
    if (moa(company, d.today) !== "Current")
      return "A current MOA at an active company is required.";
    if (p.application_deadline && p.application_deadline < d.today)
      return "Application deadline has passed.";
    if (!p.supervisor_id || !eligible(p.supervisor_id))
      return "Assign an active Intern Supervisor.";
  } else if (c.type === "posting.deactivate") {
    if (!["active", "filled", "approved"].includes(p.opp_status))
      return "Posting cannot be deactivated.";
  } else if (
    d.own
      ? p.opp_status !== "pending_company"
      : p.opp_status !== "pending_coordinator"
  )
    return "This approval belongs to a different stage.";
}
