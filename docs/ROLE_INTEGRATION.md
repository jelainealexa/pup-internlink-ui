# Role integration checklist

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
