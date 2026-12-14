import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import pg from "pg";
const ref = "ioeakvlajwsouwtdbcoh";
export function auditOptions(env, stripTemplate = false) {
  const u = new URL(env.SUPABASE_DB_URL);
  const user = decodeURIComponent(u.username),
    host = u.hostname,
    password = decodeURIComponent(u.password);
  const pool =
    /^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(host) &&
    user === "postgres." + ref;
  const direct = host === "db." + ref + ".supabase.co" && user === "postgres";
  if (
    !["postgres:", "postgresql:"].includes(u.protocol) ||
    (!pool && !direct) ||
    !["", "5432"].includes(u.port) ||
    u.pathname !== "/postgres" ||
    u.hash ||
    !password ||
    /\[YOUR-(DATABASE-)?PASSWORD\]/i.test(password)
  )
    throw new Error("Invalid connection", { cause: "target" });
  return {
    host,
    user,
    password:
      stripTemplate && password.startsWith("[") && password.endsWith("]")
        ? password.slice(1, -1)
        : password,
    database: "postgres",
    port: 5432,
    ssl: {
      rejectUnauthorized: true,
      ...(env.SUPABASE_DB_CA_FILE
        ? { ca: readFileSync(env.SUPABASE_DB_CA_FILE, "utf8") }
        : {
            ca: readFileSync(
              new URL(
                "../supabase/review/supabase-root-2021.crt",
                import.meta.url,
              ),
              "utf8",
            ),
          }),
    },
    connectionTimeoutMillis: 12000,
    query_timeout: 18000,
    application_name: "internlink_catalog_review",
  };
}
export async function readCatalog(client) {
  await client.query("BEGIN READ ONLY");
  try {
    await client.query("SET LOCAL statement_timeout='15s'");
    await client.query("SET LOCAL search_path=pg_catalog,public");
    const sql = readFileSync(
      new URL("../supabase/review/catalog-export.sql", import.meta.url),
      "utf8",
    );
    const { rows } = await client.query(sql);
    const report = rows[0]?.catalog_review;
    if (
      rows.length !== 1 ||
      report?.format !== "internlink-catalog-v1" ||
      report.objects?.length !== 24
    )
      throw new Error("Incomplete catalog", { cause: "shape" });
    return report;
  } finally {
    await client.query("ROLLBACK");
  }
}
// PostgreSQL contracts used by the connected API and its staging wrappers.
// The section function includes OUT column names in pg_proc.proargnames.
const contracts = [
  [
    "register_student",
    "text,text,text,text,text,integer,text,text,text,uuid",
    "p_first_name p_last_name p_email p_student_no p_program_code p_year_level p_section p_registered_by p_contact_no p_auth_user_id",
    "integer",
    false,
  ],
  [
    "create_opportunity",
    "integer,integer,text,integer,text[],text,text,text,text,integer,text,work_mode,date",
    "p_company_id p_supervisor_id p_title p_slots p_program_codes p_description p_qualifications p_skills p_responsibilities p_required_hours p_location p_work_mode p_deadline",
    "integer",
    false,
  ],
  ["internlink_today", "", "", "date", false],
  [
    "il_register_student",
    "integer,uuid,jsonb,text",
    "actor_id request_id entry proof",
    "boolean",
    true,
  ],
  ["il_student_ticket", "text,text,text", "num mail proof", "uuid", true],
  [
    "il_partner_write",
    "integer,uuid,jsonb",
    "actor request_id cmd",
    "integer",
    true,
  ],
  [
    "il_faculty_write",
    "integer,uuid,jsonb",
    "actor_id request_id payload",
    "boolean",
    false,
  ],
  [
    "il_sections",
    "",
    "program_code year_level section adviser students revision",
    "TABLE(program_code text, year_level integer, section text, adviser text, students integer, revision text)",
    false,
  ],
];
export function reviewFunctions(routines) {
  return Object.fromEntries(
    contracts.map(([name, args, params, result, definer]) => {
      const matches = routines.filter((r) =>
        r.signature.replace(/^public\./, "").startsWith(name + "("),
      );
      if (!matches.length) return [name, ["missing"]];
      if (matches.length !== 1) return [name, ["unexpected overloads"]];
      const [r] = matches,
        issues = [];
      if (r.signature.replaceAll("public.", "") !== name + "(" + args + ")")
        issues.push("argument types");
      if ((r.parameters ?? []).join(" ") !== params)
        issues.push("parameter names");
      if (r.result !== result) issues.push("return type");
      if (r.security_definer !== definer) issues.push("execution mode");
      if (r.sets_path !== true) issues.push("search path");
      if (r.service_execute !== true) issues.push("service access");
      if (
        name !== "internlink_today" &&
        (r.anon_execute !== false || r.authenticated_execute !== false)
      )
        issues.push("browser execution");
      return [name, issues];
    }),
  );
}

export function summarize(a) {
  const names = (fn) => a.objects.filter(fn).map((o) => o.name);
  return {
    missing: names((o) => !o.actual_kind),
    rlsDisabled: names((o) => o.kind === "table" && !o.rls),
    browserWrites: names(
      (o) => o.grants.anon.write || o.grants.authenticated.write,
    ),
    anonReads: names((o) => o.grants.anon.read),
    signedInReads: names((o) => o.grants.authenticated.read),
    readableOwnerViews: names(
      (o) =>
        o.kind === "view" &&
        !o.invoker &&
        (o.grants.anon.read || o.grants.authenticated.read),
    ),
    routines: a.routines,
    functionChecks: reviewFunctions(a.routines),
    studentNumbers: a.student_numbers,
    policies: a.policies.map((p) => [p.relation, p.policyname, p.cmd, p.roles]),
    triggers: a.triggers.map((t) => [t.relation, t.trigger_name, t.enabled]),
    constraints: a.constraints.length,
    unvalidated: a.constraints
      .filter((c) => !c.convalidated)
      .map((c) => c.conname),
  };
}
async function main() {
  const client = new pg.Client(
    auditOptions(process.env, process.argv.includes("--template-brackets")),
  );
  try {
    await client.connect();
    const report = await readCatalog(client);
    console.log(
      JSON.stringify(
        process.argv.includes("--functions")
          ? reviewFunctions(report.routines)
          : process.argv.includes("--metadata")
            ? report
            : summarize(report),
      ),
    );
  } finally {
    await client.end();
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  main().catch((e) => {
    const code = [
      "target",
      "shape",
      "ERR_INVALID_URL",
      "ENETUNREACH",
      "EAI_AGAIN",
      "ENOTFOUND",
      "ETIMEDOUT",
      "ECONNREFUSED",
      "28P01",
      "28000",
      "42501",
      "SELF_SIGNED_CERT_IN_CHAIN",
      "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
      "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
      "ERR_TLS_CERT_ALTNAME_INVALID",
      "ENOENT",
    ].find((c) => e.cause === c || e.code === c);
    console.error(
      "Catalog review failed.",
      code ??
        (/timeout/i.test(e.message)
          ? "Timeout"
          : "Check credentials, TLS or query permissions."),
    );
    process.exitCode = 1;
  });
