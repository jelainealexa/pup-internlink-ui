// Read schema metadata only. All generated DDL runs inside disposable PGlite.
import pg from "pg";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import {
  auditOptions,
  readCatalog,
  reviewFunctions,
} from "./supabase-catalog.mjs";

const client = new pg.Client(
  auditOptions(process.env, process.argv.includes("--strip-template")),
);
const db = new PGlite();
let phase = "connect";
async function snapshot() {
  const ddl = [];
  async function collect(query) {
    const { rows } = await client.query(query);
    ddl.push(...rows.map((row) => row.sql));
  }
  try {
    await client.connect();
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await client.query("SET LOCAL search_path=pg_catalog,public");
    phase = "metadata";
    // Refuse to simulate the reviewed grants if the hosted assumptions drift.
    const {
      rows: [access],
    } = await client.query(`
      select count(*) as views, bool_and(
        relowner='postgres'::regrole and reloptions=array['security_invoker=true']
        and relacl is not null
        and not exists(select from aclexplode(relacl) a
          where grantee not in (relowner,'service_role'::regrole) or is_grantable or grantor<>relowner)
        and (select count(*) from aclexplode(relacl) where grantee='service_role'::regrole)
          =(select count(*) from aclexplode(acldefault('r',relowner)) where grantee=relowner)
      ) as ok from pg_class where relnamespace='public'::regnamespace and relkind='v'`);
    if (access.views !== "7" || !access.ok)
      throw new Error("Unexpected view permissions");
    await collect(`select format('create type public.%I as enum (%s)',typname,
      string_agg(quote_literal(enumlabel),',' order by enumsortorder)) sql
      from pg_type t join pg_enum e on e.enumtypid=t.oid
      where typnamespace='public'::regnamespace group by typname`);
    await collect(`select format('create table public.%I (%s)',relname,
      string_agg(format('%I %s%s',attname,format_type(atttypid,atttypmod),
      case when attnotnull then ' not null' else '' end),',' order by attnum)) sql
      from pg_class join pg_attribute on attrelid=oid
      where relnamespace='public'::regnamespace and relkind='r' and attnum>0 and not attisdropped group by relname`);
    await collect(`select format('alter table %s add constraint %I %s',conrelid::regclass,conname,pg_get_constraintdef(oid)) sql
      from pg_constraint where connamespace='public'::regnamespace and contype in ('p','u','f','c')
      order by contype='f'`);
    await collect(`select pg_get_functiondef(oid) sql from pg_proc
      where pronamespace='public'::regnamespace and prokind='f' and
      (proname like 'internlink_%' or proname in ('register_student','create_opportunity'))`);
    await collect(`select format('revoke all on function %s from public; %s',oid::regprocedure, (select string_agg(format('grant execute on function %s to %I;',p.oid::regprocedure,r), ' ') from unnest(array['service_role','authenticated','anon']) r where has_function_privilege(r,p.oid,'execute'))) sql
      from pg_proc p where pronamespace='public'::regnamespace and proname in ('register_student','create_opportunity','internlink_today')`);
    await collect(`select format('create view public.%I with (%s) as %s grant all on public.%I to service_role',
      relname,array_to_string(reloptions,','),pg_get_viewdef(oid),relname) sql
      from pg_class where relnamespace='public'::regnamespace and relkind='v' order by oid`);
    await collect(`select format('alter table public.%I enable row level security; create policy internlink_read on public.%I for select to authenticated using (%s)',tablename,tablename,qual) sql
      from pg_policies where schemaname='public' and policyname='internlink_read' and cmd='SELECT' and permissive='PERMISSIVE' and roles=array['authenticated']::name[] and qual like '%student_no%'`);
    await collect(`select pg_get_triggerdef(t.oid) sql from pg_trigger t join pg_class c on c.oid=t.tgrelid
      where relnamespace='public'::regnamespace and not tgisinternal`);
    await client.query("ROLLBACK");
    return ddl;
  } finally {
    await client.end();
  }
}
try {
  const statements = await snapshot();
  phase = "fixture";
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key,email text,raw_app_meta_data jsonb,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql as $$select null::uuid$$;
    set check_function_bodies=off;`);
  for (const [index, sql] of statements.entries()) {
    phase =
      "fixture " +
      index +
      " " +
      sql
        .split("(")[0]
        .slice(0, 55)
        .replace(/[^a-zA-Z0-9_ .]/g, "");
    await db.exec(sql);
  }
  await db.exec("set check_function_bodies=on");
  const policies = async () =>
    (
      await db.query(
        "select tablename, policyname, roles, cmd, permissive, qual from pg_policies where schemaname='public' order by tablename,policyname",
      )
    ).rows;
  const before = await policies();
  for (const draft of [
    "student-number",
    "faculty-integrity",
    "faculty-write",
    "student-registration",
    "student-activation-metadata",
    "company-management",
  ]) {
    phase = draft;
    await db.exec(
      readFileSync(
        new URL("../supabase/drafts/" + draft + ".sql", import.meta.url),
        "utf8",
      ),
    );
    console.log(draft, "installed locally");
  }
  phase = "policy comparison";
  if (JSON.stringify(before) !== JSON.stringify(await policies()))
    throw new Error("Policy drift");
  console.log("Unchanged student read policies", before.length);
  phase = "contract checks";
  const report = await readCatalog(db);
  const checks = reviewFunctions(report.routines);
  console.log(checks);
  if (Object.values(checks).some((issues) => issues.length))
    process.exitCode = 1;
} catch (error) {
  console.error("Rehearsal failed", phase, error.code, error.position);
  process.exitCode = 1;
} finally {
  await db.close();
}
