# Database alignment review

## Direct catalog review, 13 December 2026

This read-only PostgreSQL review supersedes earlier metadata-only assumptions below. The session pooler connection used certificate and hostname verification and a read-only transaction. No domain records were queried. Use npm run db:review -- --template-brackets with the current local URI. The flag removes copied placeholder brackets in memory. Omit the flag for ordinary passwords or intentional brackets. SUPABASE_DB_URL belongs only in ignored .env.local. The bundled public certificate is Supabase Root 2021 CA from https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt and expires in April 2031.

All 17 tables have RLS enabled. The 17 tables and seven views expose no direct anonymous reads or browser writes. Thirteen authenticated SELECT policies cover self-scoped account, student, placement and submission data, completed-placement evaluations, active postings and shared reference lists. The identity helper checks active status. Forced password changes are separately enforced by the app. All 17 reviewed triggers were enabled and all 90 reported constraints validated. These catalog findings do not demonstrate isolation with live student sessions.

register_student returns the new user ID. create_opportunity returns the opportunity ID. Both return integers, execute as invoker, and permit service_role execution while denying anon and authenticated execution. Profiles default to pending with must_change_password true. Postings default to pending_company. The five local il_* wrappers were absent. Only definitions were inspected, with no RPC writes.

The student number migration requires more than widening. Replace chk_students_no, which requires exactly 12 digits, while preserving existing IDs. Widen students.student_no, applications.student_no and student_submissions.student_no together. Both internlink_check_requirements and internlink_check_placement declare v_student as varchar(12). The staging draft uses public.students.student_no%TYPE in both. Preserve and restore view dependencies v_students, v_student_placement_status and v_student_visible_evaluations, grants, indexes and affected policies. Rehearse on a disposable copy before deploying. The current student-number.sql is a transactional staging candidate.

An empty eligibility list permits all programs. The application trigger uses mandatory, before-phase, required_to_apply requirements. Acceptance locks the posting and counts other accepted applications. uq_applications_student_opp also covers withdrawn records. Year levels run from 1 through 4. MOA dates must increase. Weekly reports use Monday and no hours. The local application retains its stricter 12-hour cap and MOA start check. Company application decisions remain unchanged. The posting constraint requires faculty reviewed_by on rejection, so the local connected posting interface limits rejection to the school reviewer pending a workflow decision.

Reviewed on 13 December 2026 against the eight-page INTERNLink Database.pdf and the published Supabase REST schema for project ioeakvlajwsouwtdbcoh. This review supersedes incompatible database assumptions in earlier local proposals. The PDF describes the data model. It does not authorize deployment or database modification.

## Outcome

All 17 domain tables, seven views and both named transaction functions appear in the REST metadata. The published columns cover the attributes in the PDF. Metadata confirms names, exposed types and parameter lists. It does not establish the behavior of database functions, trigger bodies, row policies, grants or concurrent writes. No application records were fetched for this review.

The main deployment blocker is the 12-character limit on students.student_no, applications.student_no and student_submissions.student_no. The example 2023-01957-MN-0 needs 15 characters. Keep the full string, including leading zeros and hyphens. The proposed widening remains a separate migration. Never truncate or remove the campus suffix to satisfy the old limit.

## Coverage

| PDF pages | Domain tables | Connected behavior and remaining work |
| --- | --- | --- |
| 1 to 3 | users, students, faculties, company_staff | Supabase Auth owns passwords. The application resolves the active profile by auth_user_id. Faculty uses is_coordinator. Company Supervisor maps to company and Intern Supervisor to supervisor. Names, email and status live in users. No automatic linking of existing synthetic identities. |
| 3 to 4 | colleges, departments, programs, section_assignments | Program codes and departments are reference data. The coordinator can assign an empty section before registration. The adviser must match program + year level + section. A section reassignment cannot change historical placement ownership. School setup is still a preload step. |
| 4 | companies | Store contact and address fields, MOA dates and is_active. Use v_company_partnership for display. A signed MOA path is private and is not exposed in the directory. Upload and download authorization remain pending. There are no separate approval, industry, academic year or contact person columns. |
| 4 to 5 | internship_opportunities, opportunity_programs | Company Supervisor creates a pending_company posting with one staff_id, a deadline and unique program codes. First approval advances to pending_coordinator. The Coordinator reviews, then an approved posting may become active. Activation checks current dates, company activity, assigned supervisor and review evidence. A supervisor change does not update internship_placements. |
| 5 | applications | Server preflight checks the student's own identity, required documents, active posting, listed program, Manila date, MOA, duplicates and available slots. Company Supervisor decisions check own company and pending status. Acceptance checks v_opportunity_slots. Rejection requires remarks. The published enum includes withdrawn. No withdrawal workflow is inferred. Student application creation is connected. Company Supervisor decisions are connected. |
| 5 to 6 | requirements, student_submissions | is_mandatory and required_to_apply are independent. Only accepted documents for the latter gate application. Faculty review maps Approved to accepted. Save reviewed_by and reviewed_at in the eventual write. A certificate is a submission, not a placement field. Student uploads and rejected-attempt history are connected. Adviser review is connected. |
| 6 | internship_placements | Store application_id, adviser_id and supervisor_id at placement. Only accepted applications qualify. Hours approval precedes faculty completion. Preserve hours_approved_by, hours_approved_at, confirmed_by and confirmed_at. Placement creation and termination are connected. Final confirmation remains pending. |
| 6 to 7 | progress_reports | Daily time and weekly summaries share one table. Daily entries carry hours. Weekly projections use the last covered date and null hours to prevent double counting. Approved reports must lock. The weekly date convention is a local proposal. Persistence and locking need verification. |
| 7 to 8 | evaluations | The connected score is an integer from 1 through 100. Map company to supervisor_id and adviser to adviser_no. PUP special marks remain demo-only and cannot be written as scores. Exactly one locked grade per evaluator type needs database verification. |

## View contracts

| View | Use |
| --- | --- |
| v_students | Directory and section-derived adviser |
| v_company_partnership | MOA and partner status |
| v_opportunity_list | Program codes, accepted count, available slots and deadline |
| v_opportunity_slots | Acceptance capacity check |
| v_student_placement_status | Planned student placement lookup |
| v_placement_hours | Planned approved and remaining totals |
| v_student_visible_evaluations | Planned student-visible results |

The Supabase path uses accepted counts from views. The older IndexedDB demo calculates capacity from placements. That difference is intentional for preserving existing saved data during this review. Neither the demo nor a preflight response is authority to write.

## Transaction boundaries

The local student transaction calls public.register_student with the published named parameters, verifies the pending profile and stores a one-time synthetic activation proof separately. The local partner transaction calls public.create_opportunity with one supervisor and a text array of program codes. It verifies the inserted posting and the exact eligibility rows. The local stand-ins implement those signatures for tests. The direct catalog review confirmed both integer return types. The drafts now validate the exact returned IDs and resulting rows. See [function inventory](SUPABASE_MAPPING.md#backend-function-reconciliation).

The 17 public domain tables remain the target. Request receipts, synthetic activation proofs and partner events belong in the restricted il_private schema. The il_* server-only wrappers are installed on the shared mock project. Existing safeguards in Supabase must be reconciled with each draft. The earlier student and company proposals under docs/evidence/pre-17-table-alignment are historical text only.

## Before enabling writes

1. Inspect supabase/review/database-alignment.sql on an isolated copy. Review actual function definitions, trigger order, RLS policies, view security and role grants. Verify browser roles cannot write or invoke write functions. Check that student reads are limited to their own records. This inspection script was prepared locally and has not been run on the hosted project.
2. Inventory dependent views and policies before widening the three identifiers. Preserve definitions, ownership and grants in a staging migration. The local fixture creates all three views before migration and checks rollback on unexpected permissions.
3. Reuse existing keys, indexes and foreign keys. In particular, avoid an ambiguous faculties to users join. Confirm the named functions accept pending profiles, the documented program list and the intended server role. Test the Auth hook against unrelated signups and existing email collisions.
4. Test two simultaneous decisions for the last slot, stale approvals, membership changes and expired MOAs. Confirm how an empty program list and a withdrawn application should affect eligibility. The deployed trigger allows unrestricted programs and blocks duplicate applications.
5. Only after staging checks, review the synthetic feature flags in SUPABASE_MAPPING.md. Keep service secrets server-side. No hosted SQL, flags, accounts, data, GitHub branch or Vercel deployment were changed by this review.

## Local rehearsal on 13 December 2026

Run `node --env-file=.env.local scripts/rehearse-functions.mjs` from the repository root with the existing database connection. Use --strip-template only for a password wrapped in template brackets. The script reads PostgreSQL metadata under a read-only transaction and disconnects before executing DDL in disposable PGlite. No records are copied.

The script reconstructs public table columns, enums, constraints, seven invoker views with the reviewed service access, selected functions, triggers and six student read policies. It loads student-number, faculty-integrity, faculty-write, student-registration and company-management in order. It compares policy definitions and checks the eight RPC contracts. Supabase Auth is stubbed. Defaults, identity sequences, standalone indexes, unrelated policies and platform behavior are outside this rehearsal. Test real transactions and Auth hooks on a complete isolated staging copy before deployment.

## Hosted deployment on 13 December 2026

Shared mock project ioeakvlajwsouwtdbcoh now has the student-number migration, faculty integrity checks and five server RPCs. The owner selected this project for direct deployment. The five SQL files under supabase/drafts were applied in the rehearsal order within one database transaction. Do not rerun the bundle. Future changes need incremental migrations. Earlier sections describe pre-deployment findings. See TEST_REPORT.md for hosted results.

## Faculty and student verification on 13 December 2026

After student-registration.sql, the shared mock project received the incremental supabase/drafts/student-activation-metadata.sql migration. Do not reapply it. Keep the original insert trigger. The second trigger runs when an update first introduces il_ticket in Auth app metadata. Both paths use il_private.activate_student and its existing atomic pending-profile, email, expiry and single-use checks. Ordinary metadata edits that retain the key do not repeat activation.

## Student dashboard on 14 December 2026

The shared mock project now includes supabase/drafts/student-dashboard.sql. It adds two server-only functions and restricted student_actions and submission_history tables in il_private. The 17 public domain tables are unchanged. Use the authenticated Next.js student-dashboard endpoint for the current student. Missing enrollment returns 404. The response omits storage keys, review internals and other students.

The application transaction locks the posting, checks the submitted version, company agreement and remaining slots and uses the deployed eligibility and document triggers. Pending applications do not reserve slots. Rejected submission snapshots retain their private file references and review information. The Storage upload precedes the database transaction.

## Review workflows on 14 December 2026

The shared mock project received supabase/drafts/reviews.sql after student-dashboard.sql. The server-only il_reviews, il_review_file and il_decide_review functions use il_private.review_scope and il_private.review_receipts. The queue omits storage keys. Only the currently assigned adviser can retrieve the authorized student upload through the server. Company decisions record the deciding staff ID. Approval is separate from placement creation.

## Internship placements on 14 December 2026

The shared mock project received supabase/drafts/placements.sql. The service-only il_placements and il_write_placement functions use il_private.placement_candidates and il_private.placement_events. Creation captures mandatory requirement IDs, the coordinator and a request bound to its content. Placement records preserve the current section adviser and posting supervisor. Only the Coordinator can create or terminate. The termination reason is stored in private history. The placement hours view distinguishes daily rendered hours from approved hours.

## Daily attendance on 14 December 2026

Applied `supabase/drafts/attendance.sql` after placements.sql in the shared mock project. Daily `public.progress_reports` rows feed `v_placement_hours`. Private `daily_times` stores the interval and break, `open_attendance` holds one unfinished shift per placement and `attendance_events` keeps command receipts and prior attempts. The service role calls `il_attendance` and `il_write_attendance` through Next.js. No Edge Function is involved.

## Weekly progress reports on 14 December 2026

Applied `supabase/drafts/weekly.sql` after attendance.sql in the shared mock project. The weekly row in public.progress_reports uses the Monday date and NULL hours_rendered. The placement hours view still counts daily records only. il_private.weekly_rows derives current attendance. il_private.weekly_events records commands, revisions and snapshots of daily entries on submission and review. Faculty remarks are separate events.

## Evaluations and internship completion on 14 December 2026

Applied `supabase/drafts/completion.sql` after weekly.sql on the shared mock. Existing public.evaluations stores one integer score per placement and evaluator type. The assigned supervisor and adviser are taken from the placement. `hours_approved_by` and `hours_approved_at` record the supervisor decision. `confirmed_by` and `confirmed_at` record adviser completion. No public schema columns were added. Private completion_events binds each request to its actor and content. Private certificates records a unique number, placement, issue date, recorder and timestamp.

## Dashboards and reporting on 14 December 2026

Applied `supabase/drafts/analytics.sql` after completion.sql. Private report_postings and report_placements views reuse the hosted opportunity and daily hours views. The il_metrics function scopes counts to the authenticated actor and il_report accepts a fixed category only for active coordinators. Both functions are read-only and executable by the service role. No public tables or Edge Functions were added.

## Workspace and session verification on 14 December 2026

The shared mock received workspace.sql and session-profile.sql after analytics.sql. Both private preference and receipt tables use row-level security. RLS was enabled for registrations and partner_events. All 17 public and 15 private tables now have RLS enabled. The grants check found no browser write grants, anonymous reads on checked relations, or browser execution of il_ application RPCs other than a trigger-only function. The requirements and moa buckets are private. These metadata checks do not certify every policy or file path.
