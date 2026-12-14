# Role integration checklist

## 17-table database alignment

Use [the updated mapping](DATABASE_ALIGNMENT.md) for current connected roles. The Coordinator assigns sections before preregistration. The Company Supervisor creates a posting with one eligible staff member and explicit program codes. Coordinator approval follows the company review.

The normal build remains the existing demonstration. A separate build with NEXT_PUBLIC_DATA_MODE=supabase-auth shows a limited portal instead of the demo provider on every page. This is a development mode, not a release switch. Existing URLs and local demo storage are preserved. Keep the server secret in local server configuration only.

## 0. Shared authentication

- [x] Unified email and password form. No user-supplied role. Resolve the Auth UUID, profile status, forced-change flag and faculty coordinator flag on the server.
- [x] Restore the session within one tab, refresh using the SDK, recheck the profile on focus and every 30 seconds, and sign out locally. A denied profile cannot open the demo portal. Browser session storage is accessible to page scripts. Review the deployment session model before production.
- [x] Add recovery and invitation code forms with password confirmation and isolated temporary sessions. They require Supabase recovery and invite templates configured to deliver the code. No mail or live password changes were tested.
- [ ] Verify successful recovery, delivery, expiry, single use, abuse controls and revocation with a controlled test mailbox at final integration.
- [ ] Design an atomic provisioning process and forced-change path before enabling pending profiles. Setting an Auth password does not activate the application account. Keep administrative status and role changes server-controlled.
- [ ] Validate database policies, storage access, privilege boundaries and independent security review.

## 1. OJT Coordinator

| Screen or action | Current coverage | Remaining database and workflow checks |
| --- | --- | --- |
| Requirements | Coordinator-only catalog and proposed requirement validation in the opt-in UI | Separate application eligibility from mandatory classification. Version requirements and retain frozen placement obligations. |
| Faculty | faculty.save, faculty.assign and faculty.assign-section validate shapes and role | Collect faculty number, department and names without guessing. Check academic year, section conflicts, active assignments and reassignment history. |
| Partners and agreements | company.save validates fields | Verify uniqueness, approval, active status and private agreement file access. Company staff administration needs position and department. |
| Opportunities | opportunity.save, opportunity.decide and opportunity.activate validate fields and role stage | Lock the posting, verify current approval stage, agreement, capacity and staff. Record decision history. |
| Placement | Creation and termination have field checks | Verify accepted application, prerequisites, assignments and slot availability in a transaction. Faculty Adviser confirms completion. |
| Monitoring and exports | Existing demo UI | Build scoped reads and consistent approved and rendered totals. Audit private file and export permissions. |

Only the requirements preview is connected to the portal UI. The remaining command checks are available through POST /api/validate. They do not grant permission to write. See [mapping](SUPABASE_MAPPING.md) and [validation plan](VALIDATION_PLAN.md).

## 2. Faculty Adviser

- [ ] Connect assigned student registration, sections, document review, monitoring, PUP grades and completion. Resolve identifier width, alternate grades and academic year before writes.

## 3. Company Supervisor

- [ ] Connect own company profile, internship postings, assignment and application decisions. Verify same-company checks through the database as well as the API.

## 4. Intern Supervisor

- [ ] Connect assigned progress decisions, hour approval and company evaluation. Exclude application decisions and company administration.

## 5. Student

- [ ] Connect own records, applications, attendance, weekly reports and feedback. Enforce one work source per day and preserve rejected attempts.

## 6. Final integration

- [ ] Reconcile existing synthetic links, load only agreed fictional records, verify cross-role journeys, test races and rollback, and record deployment evidence. No population during the validation stage.


## 2026-12-13 Shared dashboard integration

Supabase mode now opens the existing dashboard layout. Coordinator Overview, Requirements, create and edit share WorkspaceFrame, PageHeader, Table and RequirementFields with existing screens. Submissions and other modules remain pending. Field validation never saves a record.

## Unified login update

The separate invitation code option has been removed. Students use Activate your account. Forgot password remains available.

## Faculty validation and recovery links

The connected Coordinator faculty directory and department options use Supabase. The faculty form validates the fields in SUPABASE_MAPPING.md. Provisioning and assignment changes remain disabled. Recovery uses a Supabase reset link opened in the requesting browser. Allow the app's /reset-password URL in Supabase and use the ConfirmationURL link in the recovery template.

## Faculty transactions and student preregistration

The local Coordinator workflow adds pending registration, profile edits and section assignment behind a disabled server flag. The Faculty Adviser student registration API now checks database references. A connected student form and hosted provisioning remain open.

## Student directory and synthetic activation

Faculty Advisers open Assigned students on sign-in and can search, filter, inspect profiles and validate preregistrations. Coordinators have read-only student access. The pending registration button requires the synthetic server settings. The connected Student workflow is described below.

## Company management and posting permissions

Industry Partners and Internship Postings are connected for Coordinators and Company Supervisors. Coordinators register companies and both supervisor roles. Company Supervisors maintain their company, register Intern Supervisors and perform the first posting review. The second review belongs to the Coordinator. The Intern Supervisor dashboard is separate.

## Student dashboard on 14 December 2026

Students use /dashboard/students/me for their own profile, /dashboard/requirements?view=submissions for uploads, /dashboard/internships for availability and /dashboard/applications for application status and remarks. Faculty review and company decision screens are separate work. The live test used SQL to simulate reviewer decisions.

## Review workflows on 14 December 2026

Faculty Advisers use /dashboard/requirements?view=submissions to review assigned students and download current private uploads. Company Supervisors use /dashboard/applications to decide their company's applications. See TEST_REPORT.md for scope.

## Internship placements on 14 December 2026

Coordinators open Applications to choose an accepted applicant and create a placement. The placement form uses the application revision, existing section adviser and posting Intern Supervisor. Check assignments and update their source records before saving. The student, recorded adviser, assigned Intern Supervisor and company have scoped read access. Intern Supervisors land on the placement list.

## Daily attendance on 14 December 2026

Students open `/dashboard/attendance` to clock in, cancel, clock out, log a completed shift or correct a rejected day. Assigned Intern Supervisors review daily records under `/dashboard/progress?view=reports`. Faculty Advisers and Coordinators can monitor scoped records. Company Supervisors have no daily attendance access.

## Weekly progress reports on 14 December 2026

Students use Weekly reports under Log attendance. The assigned Intern Supervisor and Faculty Adviser open Weekly reports from Progress reports. The Coordinator can monitor submitted reports under Progress Monitoring. Company Supervisors have no weekly report access. The route is `/dashboard/progress/weekly/create`.

## Evaluations and internship completion on 14 December 2026

Open Evaluations from the dashboard or Evaluations and completion from a placement. The assigned Intern Supervisor submits the performance evaluation and approves final hours. The assigned Faculty Adviser submits the academic evaluation and confirms completion. The Coordinator records certificate information. Students see results after completion. Company Supervisors have no access to the connected evaluation endpoint.

## Dashboards and reporting on 14 December 2026

On Overview or My dashboard, each role sees its own active and completed placements. Students see active-placement hours. Faculty see assigned student and document counts, supervisors see their pending progress and evaluation work, and companies see their own posting availability and pending applications. The Coordinator sees school totals and can open Reports & Analytics. Other roles cannot request report rows or export those datasets.

## Workspace and session verification on 14 December 2026

Settings and reminders are available to every mapped role. Students can see returned work, advisers see pending documents, Intern Supervisors see progress and evaluation obligations, and Company Supervisors see pending applications and expiring agreements. The Coordinator sees school-level work. Intern Supervisors have assigned posting and My Interns views. Company navigation omits progress and evaluation actions outside its authority.
