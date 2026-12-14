import type { resolveRole } from "./identity";
import { partnerData } from "../lib/partnerData";
type Actor = Exclude<Awaited<ReturnType<typeof resolveRole>>, Response>;
export async function partnerScope(a: Actor) {
  if (a.role === "Coordinator") return null;
  if (a.role !== "Company Supervisor") return false;
  const r = await a.admin
    .from("company_staff")
    .select("company_id")
    .eq("user_id", a.userId)
    .eq("user_role", "company")
    .single();
  const id = r.data?.company_id;
  return !r.error && Number.isSafeInteger(id) && id > 0
    ? (id as number)
    : false;
}
export async function loadPartners(a: Actor, own: number | null) {
  const db = a.admin;
  const writes = process.env.INTERNLINK_PARTNER_MODE === "synthetic";
  const company =
    "company_id,company_name,address,contact_email,contact_no,moa_start,moa_end,is_active";
  const posting =
    "opportunity_id,company_id,supervisor_id,title,slots,opp_status,updated_at,reviewed_by,application_deadline,available_slots,accepted_count,program_codes";
  const read = async (table: string, fields: string) => {
    let q = db.from(table).select(fields, { count: "exact" });
    if (own) q = q.eq("company_id", own);
    const r = await q.order("company_id");
    if (r.error || !r.data || r.data.length !== r.count) throw Error();
    return r.data as unknown as Record<string, unknown>[];
  };
  const [base, employees, postings, statuses, programs] = await Promise.all([
    read("companies", company),
    read(
      "company_staff",
      "staff_id,user_id,user_role,company_id,company_position,company_department",
    ),
    read("v_opportunity_list", posting),
    read("v_company_partnership", "company_id,moa_status,partnership_status"),
    db
      .from("programs")
      .select("program_code,program_name", { count: "exact" })
      .order("program_name"),
  ]);
  if (
    programs.error ||
    !programs.data ||
    programs.data.length !== programs.count ||
    statuses.length !== base.length
  )
    throw Error();
  const companies = base.map((c) => ({
    ...c,
    ...statuses.find((s) => s.company_id === c.company_id),
    company_id: c.company_id,
  }));
  if (
    own &&
    (companies.length !== 1 ||
      [...companies, ...employees, ...postings].some(
        (r) => r.company_id !== own,
      ))
  )
    throw Error();
  const ids = employees.map((r) => r.user_id);
  const users = ids.length
    ? await db
        .from("users")
        .select(
          "user_id,user_role,first_name,last_name,email,account_status,must_change_password,auth_user_id",
          { count: "exact" },
        )
        .in("user_id", ids)
    : { data: [], count: 0, error: null };
  if (
    users.error ||
    !users.data ||
    users.data.length !== ids.length ||
    users.count !== ids.length
  )
    throw Error();
  const staff = employees.map((row) => {
    const u = users.data.find((u) => u.user_id === row.user_id);
    if (!u || u.user_role !== row.user_role) throw Error();
    return {
      ...row,
      first_name: u.first_name,
      last_name: u.last_name,
      email: u.email,
      account_status: u.account_status,
      available:
        u.account_status === "active" &&
        u.must_change_password === false &&
        !!u.auth_user_id,
    };
  });
  for (const p of postings)
    if (
      p.supervisor_id !== null &&
      !employees.some(
        (s) => s.staff_id === p.supervisor_id && s.company_id === p.company_id,
      )
    )
      throw Error();
  return partnerData.parse({
    programs: programs.data,
    companies,
    staff,
    postings,
    own,
    writes,
    today: new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Manila" }).format(
      new Date(),
    ),
  });
}
