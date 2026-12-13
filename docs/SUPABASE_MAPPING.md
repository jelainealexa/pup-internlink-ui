# Supabase mapping and validation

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
