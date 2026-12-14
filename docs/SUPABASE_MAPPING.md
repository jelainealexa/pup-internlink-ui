# Supabase mapping and validation

## Backend function reconciliation

The connected app uses Next.js route handlers in app/api, Supabase Auth and the Supabase Data API. The server calls PostgreSQL functions with the JavaScript client's rpc method. No Supabase Edge Function invocation, deployment directory or Edge runtime entrypoint was found in application sources. No direct Edge endpoint strings were found in public database function sources or trigger definitions. This check did not inventory deployments through the Supabase Management API. Separate deployments, indirect URLs and external schedulers remain outside the evidence.

### Function inventory

| Function | Hosted catalog | Caller and purpose |
| --- | --- | --- |
| register_student | Matches, returns integer | Student wrapper uses the returned users.user_id and verifies the pending profile, number, section and adviser |
| create_opportunity | Matches, returns integer | Partner wrapper uses the returned opportunity_id and verifies the company, supervisor, status, title, slots and exact program links |
| internlink_today | Matches, returns date | Partner wrapper uses the database business date |
| il_register_student | Missing | POST /api/students adds acting-adviser verification, request receipts and activation proof |
| il_student_ticket | Missing | POST /api/student-activation checks the pending profile and one-time proof |
| il_partner_write | Missing | POST /api/partners enforces company scope, approval stage and revision checks |
| il_faculty_write | Missing | POST /api/coordinator/faculty-write checks coordinator access, versions and assignments |
| il_sections | Missing | GET /api/coordinator/faculty-write supplies membership revisions for assignment |

Run `npm run db:review -- --template-brackets --functions` with the current local connection. An empty issue list means the inspected function matches its expected input types and names, return type, execution mode, configured search path presence and relevant execution grants. Missing or ambiguous signatures need review. The check never executes a domain function. A passing signature check alone does not verify the transaction body, trigger behavior or authorization under real sessions.

### Staging boundaries

The local faculty scripts reuse existing uq_users_id_role, uq_faculty_user_id, fk_faculty_users, fk_faculty_departments and uq_section_one_adviser. Creating a second relationship could make the faculty directory join ambiguous. Rehearse drafts against an isolated copy with these keys present. The student number migration and Auth trigger review remain outstanding. Retain the application role checks and receipts when testing the two registration functions. Direct client execution of either base function is denied by the current grants. No hosted changes were made.

## 17-table database alignment

The [17-table alignment review](DATABASE_ALIGNMENT.md) is the current mapping, including the published RPCs and all seven views. It supersedes earlier schema proposals below, including academic year columns, a separate MOA approval flag, multiple posting supervisors, faculty-created section assignments and placement-based slot counts. Retain the earlier notes as implementation history only.

The connected forms use /api/students, /api/partners and /api/validate. The default configuration disables writes. The local wrappers delegate registration and posting creation to register_student and create_opportunity. Synthetic settings remain server-only. INTERNLINK_STUDENT_MODE=synthetic requires a stable INTERNLINK_REGISTRATION_SECRET and the student wrapper. INTERNLINK_PARTNER_MODE=synthetic requires the partner wrapper. INTERNLINK_FACULTY_WRITES=enabled requires the faculty wrapper. None of these settings should be enabled on the hosted deployment before staging verification.

Working branch integration/supabase, based on frontend 893c459. This update supersedes the application decision and completion rows in VALIDATION_PLAN for backend preflight. The unified sign-in form is unchanged apart from heading semantics.

## Request boundary

POST /api/validate accepts one JSON command with a Supabase Bearer token. The request body limit is 64 KiB. The route verifies the token with Supabase, reads the active profile by Auth UUID, rejects forced password changes, and checks the current role. The command cannot provide its actor. Dates use Asia/Manila as a provisional business day.

Example body for a Company Supervisor

    {"type":"application.decide","id":"17","decision":"Rejected","reason":"Required experience missing"}

Use the decimal database application ID. The server checks the user's company_staff link and restricts the application through its opportunity's company. A missing or unrelated application is denied. Staff visibility and assignment rules for other operations require future scoped queries.

Response 200 means field and role checks passed. Read mappingGaps before planning storage. Every successful response includes saved=false. Column projections stay internal. No endpoint writes data or returns a permission token. The normal portal still uses the demo service. The endpoint does not replace the revision, receipt, authorization and transactional checks required at write time.

Malformed JSON returns 400, absent or invalid identity 401, forbidden scope 403, oversized body 413, wrong media type 415 and invalid payload 422. Missing server configuration returns 503. Unsupported commands fail validation.

## Field mapping

The public Data API metadata was read without selecting business records. See app/server/preflight.ts for field projections and tests/unit/preflight.test.ts for examples. Database keys must be resolved from trusted relationships. Never cast a demo account ID into a database user ID.

| Frontend | Database target | Outstanding checks or storage |
| --- | --- | --- |
| Account | users.auth_user_id links Supabase Auth to users.user_id. faculty uses faculties.is_coordinator. company means Company Supervisor and supervisor means Intern Supervisor. | Preserve session revocation, invitations and password change flow. |
| student.save | users names and email, students.student_no, year_level and normalized section | Resolve programs.program_code using programs and departments. Reconcile section_assignments and academic year. All three student_no columns in students, applications and student_submissions currently limit text to 12. Preserve longer values and block writes until widened. |
| company.save | companies contact, name, address and agreement dates | Require ownership and protect agreement changes. Industry, academic year, contact person and approval need mapping. Do not assume is_active means approved. |
| requirement.save and submission.review | requirements phase before/during/after, is_mandatory. student_submissions uses accepted for Approved. | required_to_apply is a separate gate. Track versions, reviewer assignment and private files. |
| opportunity.save | internship_opportunities slots, required hours, title, description, location, work mode and skills | Resolve opportunity_programs, multiple supervisor links, deadline and year. Preserve approval and assignment history. |
| application.create and application.decide | applications pending/accepted/rejected and decision_remarks | Company Supervisor in the same company decides. Recheck pending state, prerequisites and uniqueness at write time. No withdrawal command inferred from enum. |
| placement.create, placement.complete and placement.terminate | internship_placements active/completed/terminated, dates and required hours | Faculty Adviser completes according to the updated frontend. Verify assigned faculty, hours approval, completion prerequisites and allocation in the transaction. |
| attendance.create, report.create, report.weekly, report.monitor and report.decide | progress_reports daily/weekly, hours, activities and supervisor decision | Separate attendance links, rejected replacements and faculty monitoring are missing from the exposed model. Never count both a weekly row and its source attendance. |
| evaluation.submit | evaluations.score maps integer scores only | Keep PUP scale and special marks distinct. Preserve decimal scores. Verify obligation, evaluator assignment and date. |

## Before write integration

Use supabase/audit/validation-inventory.sql to compare actual constraints, policies, views and routines in a separate review. The Data API does not certify their behavior. Resolve gaps before enabling saves. No changes to the live schema or data are part of this phase. Authenticated application joins have been tested with mocks only.


## 2026-12-13 Shared authentication and coordinator preview

Five additional field checks cover faculty.save, faculty.assign, faculty.assign-section, opportunity.decide and opportunity.activate. The coordinator requirements GET checks the role and fails closed on partial results. No domain writes are enabled. See the [role checklist](ROLE_INTEGRATION.md).

## Faculty validation and recovery links

GET /api/coordinator/faculty joins faculties to users for non-coordinator faculty. GET /api/coordinator/departments supplies department_code and department_name. POST /api/validate handles faculty.save with saved=false.

| Form field | Database field | Validation |
| --- | --- | --- |
| Faculty number | faculties.faculty_no | Immutable on edit, unique, up to 12 characters |
| Department | faculties.department_code | Must exist in departments |
| First and last name | users.first_name, users.last_name | Required, up to 100 characters each |
| Email | users.email | Up to 150 characters, case-insensitive duplicate check |
| Status | users.account_status | New accounts start pending. Only active and inactive can switch here. |

The server resolves faculties.user_id and verifies the linked role. Before deactivation it checks section_assignments.faculty_no, v_students.adviser_id and active internship_placements.adviser_id. Recheck in a transaction before enabling writes. Review supabase/drafts/faculty-integrity.sql against deployed constraints, grants, row-level security and concurrent assignment changes before applying it.

## Faculty transactions and student preregistration

The Coordinator API at /api/coordinator/faculty-write accepts a requestId and command. Faculty edits include expected.updatedAt and expected.oldDepartment from the loaded form. Registration creates a pending users row with must_change_password and no Auth link, plus a non-coordinator faculties row. Edits allow names and department. Email correction is limited to unlinked pending profiles. Changes to account status require a separate access workflow.

GET returns registered sections grouped by program_code, year_level and section. The revision covers membership and assignment. POST checks the revision, active adviser and acting coordinator. It joins students to applications by student_no and internship_placements by application_id to block conflicting active placements. The transaction verifies the resulting adviser through v_students, preserves placement history and stores a request receipt bound to actor and payload.

For staging, reconcile faculty-integrity.sql and faculty-write.sql with existing keys before applying in that order. Avoid duplicate faculty-to-user foreign keys that make PostgREST joins ambiguous. Verify identity defaults, the v_students definition, unique section keys, service_role access and denial of direct table writes to browser roles. Test locks and concurrency on a disposable instance. Enable INTERNLINK_FACULTY_WRITES=enabled only on the server after staging verification. Unset it to disable writes. No migration or configuration was applied to the hosted project.

For a new student.save request, program must be a registered program code. The server resolves the acting adviser, normalizes year and section and checks section ownership and duplicates. It preserves the entire student number. Academic year storage, unassigned sections, activation and identifiers exceeding the current 12-character limit remain explicit gaps. Student edits still use field and role checks only.

## Student directory and synthetic activation

GET /api/students reads v_students. Coordinators see all rows. Faculty Advisers are filtered by their own faculties.faculty_no and get program_code choices from GET /api/students?view=programs. A partial or out-of-scope response fails closed. POST /api/validate remains read-only.

POST /api/students takes the original student input and a request UUID. The server derives a temporary password using a dedicated key, actor, request ID and normalized form. Only its SHA-256 digest is passed to il_register_student. The transaction records the academic year, inserts a pending user and student, verifies adviser mapping and stores the receipt. A new section can only be created when empty. Existing unassigned cohorts require coordinator action. Identical retries by the assigned registrar can recover the same password while pending and unexpired.

The activation route checks the number, email and password digest through il_student_ticket at both steps. The browser never receives the ticket. Final submission creates a synthetic Auth identity with server-owned app metadata. The auth.users insert trigger consumes the ticket, applies optional name corrections and links the active profile. The API checks the link before confirming success. No password is stored in profile tables.

### Staging checklist

1. Compare deployed identity defaults, role grants, student number references, unique keys, v_students, registration triggers and row security against the local fixture. Take a schema backup including view definitions, ownership and grants.
2. Rehearse student-number.sql on an isolated copy. Reconcile dependent views and policies within the migration before widening columns. The local fixture now includes the three dependent views before widening. The draft rolls back on incompatible dependencies. Restore the view with its original permissions. Confirm the section key on program_code, year_level and section is unique.
3. Rehearse student-registration.sql with a restricted function owner and review all grants. Check that regular clients cannot write privileged rows, execute private functions or set activation app metadata. Test unrelated signups and the exact deployed Auth insert behavior. Exercise failures and concurrent requests before enabling writes.
4. In synthetic staging only, configure server-only INTERNLINK_STUDENT_MODE=synthetic and INTERNLINK_REGISTRATION_SECRET with at least 32 random bytes encoded as text. Keep the key stable for retries. Leave the mode unset to disable registration and activation. The app currently pins the configured project URL. A separate staging project requires updating that allowlist consistently before testing.
5. Test a disposable @example.test identity end to end. Include wrong input, expiry, conflicting assignments, interrupted requests, repeated submissions, link verification and subsequent sign-in. No hosted settings were changed.

## Company management and posting permissions

GET /api/partners loads companies, company_staff, matched users and internship_opportunities. Coordinator access spans companies. Company Supervisors must have a single matching company_staff record. Intern Supervisors have no administration access. Unknown links, partial reads and inconsistent roles fail closed. The connected API uses POST /api/partners with command, requestId and save. The old generic company and posting preflight requests now point callers to the scoped route.

| Workflow | Current schema | Staging additions |
| --- | --- | --- |
| Company | companies.company_id, company_name, address, contact_email, contact_no, is_active | industry, contact_person, academic_year and il_version |
| Agreement | moa_start and moa_end | moa_approved is separate from is_active. Dates are inclusive in Manila. Existing approvals require review. |
| Supervisor | company_staff.user_id, user_role, company_id, company_position, company_department, contact_no | Pending users are created in the same transaction. company means Company Supervisor and supervisor means Intern Supervisor. |
| Posting | internship_opportunities.company_id, supervisor_id, opp_status, slots, required_hours and work_mode | il_posting_staff maps additional active supervisors. The first selection remains supervisor_id. il_company_approval and il_school_approval identify both decisions. |
| History | internship_placements.supervisor_id remains unchanged | il_partner_events records actor, request, operation, fingerprint, result ID and assignment or rejection details. |

The local candidate is supabase/drafts/company-management.sql. Compare existing defaults, enum values, keys, policies, grants and triggers in an isolated staging copy first. Review duplicate contact emails, duplicate company names, staff role mismatches, existing assignments, MOA approvals and legacy decisions. Verify that client roles cannot write protected fields or call il_partner_write directly. Review the function owner's privileges and test concurrent writes and table locks. Reconcile changes to program eligibility and any other posting writers with approval invalidation. Keep application availability and placement capacity checks separate from the posting status.

Set server-only INTERNLINK_PARTNER_MODE=synthetic only after the staging schema and permissions are verified. Unset it to disable saves. The pre-migration view reads the original columns, displays unverified agreement approval and supports validation for new companies, staff and postings. Existing versioned mutations require the new columns. The app currently pins the Supabase project URL. Do not direct a staging rehearsal at production.

## Hosted deployment on 13 December 2026

The five il_* RPCs are installed on ioeakvlajwsouwtdbcoh. Earlier draft instructions describe the pre-deployment state. The local rehearsal script targets the original schema and should only run against a pre-migration snapshot. Deployment did not enable Vercel flags.

## Connected Coordinator verification on 13 December 2026

The ignored .env.local selects supabase-auth with INTERNLINK_FACULTY_WRITES=enabled, INTERNLINK_PARTNER_MODE=synthetic and INTERNLINK_STUDENT_MODE=synthetic. Keep INTERNLINK_REGISTRATION_SECRET stable and server-only. The local app writes to the shared mock project.

To rerun the read-only directory and permission checks, point PLAYWRIGHT_BASE_URL at the local Supabase-mode server, set RUN_COORDINATOR_CHECK=1 and run `node --env-file=.env.local node_modules/@playwright/test/cli.js test coordinator-live.spec.ts --reporter=list`. The test uses the ignored synthetic credentials and signs out its sessions.

## Student dashboard on 14 December 2026

The deployed il_student_dashboard and il_student_action functions are service-only. The server supplies the verified user ID. Local writes require INTERNLINK_STUDENT_MODE=synthetic. Use fictional documents only. The existing private requirements bucket stores files under server-generated identifiers. The local portal is running on port 3174. Vercel was unchanged.

## Review workflows on 14 December 2026

GET /api/reviews derives the review type from the verified account. Faculty downloads require the submission ID and original version. POST uses the existing student synthetic flag for advisers and partner synthetic flag for company supervisors. The server supplies actor identity. Use the existing ignored local credentials. The shared mock database retains Sample Industry Partner and its company@example.test Company Supervisor.

## Internship placements on 14 December 2026

GET /api/placements resolves the verified account. The Coordinator also receives accepted applications and blocking reasons. POST requires Coordinator access and the existing synthetic partner mode. The server ignores client identity and rejects assignment overrides. The new functions enforce current authorization and version checks within the write transaction.

## Daily attendance on 14 December 2026

`/api/attendance` resolves the bearer identity and validates commands before calling PostgreSQL. Student writes require `INTERNLINK_STUDENT_MODE=synthetic` and assigned Intern Supervisor decisions require `INTERNLINK_PARTNER_MODE=synthetic`. Scope comes from placement relationships. Commands use an actor-bound request ID. Cancellation and time out require the open shift revision. Corrections and decisions require the loaded report version.

## Weekly progress reports on 14 December 2026

The Next.js `/api/weekly` route verifies the bearer identity, validates strict payloads and calls service-only PostgreSQL functions `il_weekly` and `il_write_weekly`. No Supabase Edge Function is involved. Student and adviser writes use the synthetic student flag, while Intern Supervisor decisions use the synthetic partner flag. Each write locks its placement and checks role, assignment, version and request content.

## Evaluations and internship completion on 14 December 2026

`/api/completion` validates sessions and strict commands. The service role calls `il_completion` and `il_write_completion` through Next.js. No Edge Function is used. Student reads expose submitted results only for completed placements. Evaluators see their own results and submission status for the other obligation. Coordinators monitor results and record certificate information. Adviser writes use the synthetic student flag. Supervisor and coordinator writes use the synthetic partner flag.

## Dashboards and reporting on 14 December 2026

Next.js GET /api/analytics resolves the signed-in identity for counts. A category requests a coordinator-only report. Both responses are private and uncached. No actor override or arbitrary query is accepted. The report functions omit authentication data, storage paths and private command history. All exports use the same filtered rows shown in the browser.

## Workspace and session verification on 14 December 2026

Next.js /api/account resolves the active user before calling il_account or il_save_account. Profile writes support first name, last name and reminder preferences only. The account revision and actor-bound request digest guard against stale edits and mismatched retries. Supabase Auth handles passwords. The server verifies the bearer with getUser before passing the verified subject and session claim to il_session_profile. The database identity helper also checks the session and account state. See [Supabase session guidance](https://supabase.com/docs/guides/auth/sessions).

## Supabase release candidate on 14 December 2026

After session-profile.sql apply drafts/confirmed-email.sql. The Auth update trigger syncs linked public.users addresses on a confirmed email change. The review script tests this with a temporary trigger source and rolls back profile edits. Auth user metadata intrack_preferences contains only display choices. Roles continue to come from the verified profile.
