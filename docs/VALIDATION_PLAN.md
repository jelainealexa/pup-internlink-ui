# Backend and database validation plan

2026-12-13 | Local design draft | FND-009, AUTH-001 through AUTH-004, STU-005

Start with the information each workflow needs. Keep the current synthetic Auth links isolated. Pause imports, additional provisioning, live schema changes and hosted data tests. Use invented examples in memory or disposable local transactions during development. The final mock test uses fictional records only.

## Delivery order

1. **Agree on fields and rules.** Review the table below against [Business rules](BUSINESS_RULES.md). Resolve the open decisions before encoding them as permanent restrictions.
2. **Define the backend contract.** Specify allowed inputs per command, actor and assignment checks, state changes, errors and transaction boundaries. Test valid and invalid payloads locally without hosted credentials.
3. **Verify database enforcement.** Run the [catalog audit](../supabase/audit/validation-inventory.sql) in an authorized SQL session. Compare results to the table, then draft missing constraints, policies and transactional functions. Test migrations and rollback on a disposable database.
4. **Connect the interface.** Map typed commands to the validated service. Show field errors and preserve input on conflicts. Verify that API failures cannot open a demo session. Test with mocked responses.
5. **Load final mock data.** After the preceding checks pass, reconcile existing synthetic Auth UUIDs before loading related rows. Verify all five roles, denied actions, concurrent writes, files and reports. Record results and a cleanup plan limited to the test batch.

## Information and validation by workflow

These are proposed checks. A column exposed through the Data API does not establish which constraints or policies are in force. Numeric limits, review gates and lifecycle choices follow the reversible demo policies in [Business rules](BUSINESS_RULES.md) pending owner review.

| Workflow and required information | Backend responsibility | Database responsibility | Rejection or boundary test |
| --- | --- | --- | --- |
| Identity. Auth UUID, email, names, role, status, password-change flag | Verify token on every protected action. Resolve the active account and current profile from the UUID. Restrict pending or forced-change accounts to appropriate access flows. Ignore client role claims. Revoke prior sessions and unused requests on administrative credential changes. | Unique linked UUID and normalized email. Reference Auth identity. Restrict status and role values. Protect privileged fields from self-editing. | An inactive user with a valid token cannot read a dashboard. A student cannot self-promote. |
| Student. Student number, names, email, program, academic year, year level, section | Require nonblank fields. Preserve the identifier as text. Check program and section membership. Keep contact details optional unless required by policy. | Unique student number and account link. Foreign keys to user and program. Require a student role. Model academic year separately from placement year. | Preserve 2023-01957-MN-0 exactly. Reject duplicate numbers even on concurrent signup. |
| Faculty. Faculty number, department, coordinator flag, advising assignments | Resolve faculty plus coordinator flag. Check current assignment for every advisee action. Only authorized staff can change assignments. | Unique faculty number and user link, department reference, validated assignment references and history. | A former adviser cannot review a new submission. Missing faculty profile grants no coordinator access. |
| Company and staff. Company name, address, contact person, email, phone, agreement dates, approval, staff account, position and department | Require complete contact details and valid dates. Authorize company administrators only within their company. Assigned Intern Supervisors handle operational decisions. | Unique normalized company name and contact email. Start no later than end. Validate staff role and company link. Enforce same-company assignments. | Cross-company assignment fails. Expired agreements block new placement while preserving existing records. |
| Requirements and files. Name, phase, mandatory flag, application gate, student, private file reference, attempt, review | Check file type, size, content and ownership. Authorize every download. Only the assigned reviewer decides the latest pending attempt. Rejection requires a reason. | Private storage policies. Unique attempt per student and requirement version. Preserve earlier attempts. Record reviewer and timestamp together. | A second review fails. An unrelated student cannot download a file using its path. |
| Opportunity. Company, assigned Intern, title, description, slots, hours, location, mode, qualifications, skills and duties | Validate positive capacity and hours. Company approval precedes coordinator approval and explicit activation. Material edits restart approval. Check agreement and assigned staff eligibility. | Positive whole slots, positive hours, valid references. Guard transitions and capacity changes in a transaction. Derive availability separately from Active. | Reject capacity below allocation. Active with an expired agreement is unavailable. |
| Application. Student, opportunity, decision, reviewer and conditional reason | Derive student from session. Check availability and phase gates. Only assigned Intern decides a pending request once. | Unique student and opportunity pair. Enforce pending-to-decision transition, rejection reason, reviewer and time. | Simultaneous duplicate applications produce one row. A second decision changes nothing. |
| Placement. Accepted application, adviser, Intern, dates, required hours and frozen obligations | Recheck agreement, prerequisites, same-company assignment and availability. Create the placement, mandatory snapshot and two evaluation obligations atomically. | Unique application link. Enforce one ongoing placement per student, ordered dates and positive hours. Lock allocation before counting non-terminated placements. | Two requests for the last slot yield one placement. Completion retains the slot. Termination releases it once. |
| Attendance and reports. Placement, work date, hours, activities, weekly range, attendance links, review and faculty remarks | Require dates within placement through today. Demo daily limit is greater than zero through 12 hours. Weekly periods span 1 to 7 days. Separate faculty monitoring from Intern approval. | One work source per placement and date. Prevent overlapping daily and attendance claims and reuse of pending or approved entries. Retain rejected attempts. Derive rendered and approved totals separately. | Two eight-hour days produce 16 rendered hours before and after weekly submission. Only approval adds 16 approved hours. |
| Evaluation. Placement, type, assigned evaluator, date, score and comments | Only assigned faculty or Intern submits their own obligation. Demo score range is 0 through 100. Preserve submitted evaluations on reassignment. | Unique placement and type. Create both obligations at placement creation. Enforce evaluator type, submission completeness and immutability. | A third evaluation, self-evaluation or edit after submission fails. |
| Completion and certificate. Placement, decision, confirmation and certificate reference | Coordinator verifies approved hours, frozen mandatory approvals, both evaluations, no pending reports and no unreported attendance. Authorize certificate access separately. | Recheck all prerequisites in one transaction. Preserve decision history. Enforce valid terminal transitions and certificate linkage. | Rendered hours alone cannot complete a placement. A concurrent rejection prevents stale completion. |
| Reports and exports. Authorized scope, filters, time period and columns | Apply identical scope to screens, CSV, print and downloads. Use placement year for My Interns. | Restrict underlying rows and views. Use shared totals and posting status calculations. | Filtering or exporting cannot reveal another company's interns. |

## Command and database boundaries

- Accept only declared input fields and types. Reject unknown fields, blank required text, invalid calendar dates and nonfinite numbers. Derive actor, timestamps, ownership and calculated values on the server. Never persist a demo password verifier.
- For protected commands require a request ID and the revision captured when the form loaded. Bind the receipt to actor, operation and content. Same request and content returns the recorded result. Changed content or stale revision returns a conflict without partial writes.
- Return a stable code and field errors. Use 400 for malformed input, 401 for missing or invalid credentials, 403 for denied access, 409 for conflicting state and 422 for field or business-rule violations. Keep SQL details and credentials out of responses.
- Use row-level security and grants for direct access. Review views, functions, storage and privileged paths separately. Deny direct writes that could bypass command checks. Use database constraints for row invariants and transactional operations for cross-row rules. Keep history, receipts and changes atomic.
- Verify with two simultaneous transactions as well as single requests. A rejected operation must leave business records, counters, files and history consistent.

## Decisions before migrations

| Question | Proposed working rule | Evidence needed |
| --- | --- | --- |
| Which student numbers are valid? | Support the 15-character example, retaining zeros and hyphens. Do not infer a single campus pattern or maximum from one example. | Confirm older and other-campus formats. The current 12-character limit is too short. Review every reference, view, policy and function before replacing the provisional width draft. |
| What consumes a slot? | Count ongoing and completed placements. Acceptance alone reserves none. | Compare the actual definitions of v_opportunity_slots and v_opportunity_list with the demo. An accepted_count column alone cannot settle this. |
| Which documents gate each action? | Separate required_to_apply from mandatory Before approvals for acceptance and placement. Freeze completion obligations at placement creation. | Resolve submitted versus approved wording and define versioning for edits. |
| Which academic and company fields are mandatory? | Require academic year and section context. Preserve department, position and contact details. | Map missing academic year and contact person fields. Confirm section assignment cardinality and whether coordinator profiles require a faculty number. |
| How do reports and evaluations persist? | Preserve attendance links, replacements, independent faculty remarks and two obligations. | Verify support for these records, evaluation rubric, precision and completion authority before migration. |
| Which deadlines, time zone and file limits apply? | Keep dates, file limits and program eligibility configurable. | Confirm institutional time zone, permitted file types, size and retention. Do not infer eligibility rules from column names. |

## Current scope

The isolated sign-in check tests identity mapping only. It does not establish complete portal authorization. The existing student-number SQL is an unapplied draft. No validation in this document is claimed as verified database enforcement.


## 2026-12-13 Backend field validation

Use the updated role and grading rules below in place of the earlier application and placement proposals. The Company Supervisor decides applications within their company. The Faculty Adviser completes placements. PUP grade marks must survive mapping. See [Supabase mapping](SUPABASE_MAPPING.md).
