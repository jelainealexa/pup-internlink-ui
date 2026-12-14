# Business rules and demonstration policies

## 17-table database alignment

For the connected backend, use the [17-table alignment review](DATABASE_ALIGNMENT.md). Pre-registration requires an existing coordinator-assigned section. Only a Company Supervisor creates postings for their company. A posting has one supervisor and a list of registered programs. Acceptance uses the database availability view. Daily reports carry hours, weekly summaries do not. Evaluation scores must be integers from 1 through 100. Existing IndexedDB demo behavior is preserved.

The current Google Doc assigns application decisions to the Company OJT Coordinator or Company OJT Supervisor for their own postings. The school OJT Coordinator monitors decisions and creates placements. The Internship Supervisor manages assigned intern progress and evaluations. Earlier decision policies below describe historical releases. See [Revised interface content review](REVISED_INTERFACE_CONTENT.md#application-management-ownership).

The complete 23-page **PUP INTERNLINK_System Flow.pdf** and seven-page **DSI - Interface Content.pdf** are supplied sources. Updated explicit interface requirements take precedence; unresolved institutional policies remain reversible demonstration choices. Its text is retained in [specification-text.txt](evidence/specification-text.txt), hash recorded in REPOSITORY_AUDIT. It refers to an unavailable approved ERD. No separate approved SQL/API/permission matrix/rubric exists locally. The following distinction is essential: source-supported requirements are implemented using explicitly reversible demonstration policies where the source is incomplete.

| Source-supported rule | PDF / implementation |
| --- | --- |
| Credentials/active accounts/role restrictions | p.1; service.ts / scopedDatabase / Workspace / PortalPage. Simulated only. |
| Required unique student number/email, academic identity and successful profile redirect | pp.3–4; student.save / Students. |
| Unique company name/contact email, required contact/address/MOA; supervisor belongs to company and account | pp.6–7; company.save / supervisor.save. |
| Mandatory/Optional requirements; Pending/Approved/Rejected submissions; rejection reason/reviewer | pp.8–10; submission commands, Blob persistence and attempt history. |
| Mandatory documents submitted before placement | p.10, references absent ERD; stricter approved-latest policy below is a demo assumption. |
| Registered company, required title/description, positive slots; conditional opportunity approval | p.11; opportunity commands; approval adopted in demo. |
| Pending/Accepted/Rejected applications, reason/history, accepted-to-placement | pp.12–14; persistent application commands/history. |
| Accepted application, unique placement per application, readonly derived context, required dates/hours/registered faculty/same-company supervisor | pp.15–16; placement.create. |
| Ongoing/Completed/Terminated states; actual certificate information | pp.14–17,23; placement commands / Certificate records. |
| Completion = rendered / required ×100; 243/486=50%; report details/review | pp.18–19; rules.hours and report commands. |
| At most two evaluations by assigned company supervisor/faculty; Pending/Submitted; completion summary | pp.19–20; exactly two obligations at placement creation, authorized submission only. |
| Seven report categories, filters, generation, export/print | pp.20–21; reporting.ts / Reports. |

## Adopted demonstration policies

These resolve BR-Q01–18 from the historical audit for independent front-end operation; institutional approval is still required before real integration. Decisions D-016–026 contain rationale.

| Topic / former question | Reversible implemented policy |
| --- | --- |
| IDs/entities BR-Q01 | Opaque internal IDs, separate public student number; normalized front-end types, not SQL assertions. |
| Accounts BR-Q02 | Student/supervisor maintenance provisions linked synthetic accounts with public demo verifier. Faculty and both supervisor roles have explicit coordinator/company-scoped administration. Students start Pending Activation; bound local invitation/activation/reset workflows are implemented; no production email/authentication. Active account required. |
| Roles BR-Q03 | Coordinator manages records/decisions/completion; students submit own documents/applications/reports; current assigned faculty review requirements, monitor progress with separate remarks and submit faculty evaluations; assigned Intern Supervisors decide assigned applications, approve/reject progress and submit company evaluations. Interns may inspect relevant Before application documents. Company administrators manage only their own company/postings/Intern accounts/assignments. Read scopes and command scopes both checked. |
| Mandatory requirements BR-Q04 | All current mandatory Before Internship requirements' latest attempts must be Approved for acceptance and placement. This is intentionally stricter than PDF 'submitted'; not an approved ERD fact. |
| Resubmission/version BR-Q05 | Only missing/rejected documents resubmitted; immutable prior attempts, latest pending reviewed once, reason/time/reviewer retained. Requirement definitions can be edited; required IDs frozen on placement creation to avoid retroactive mandatory additions. No review reversal. |
| Opportunity BR-Q06 | New postings Pending Approval - Company; company approval submits to Pending Approval - Coordinator; coordinator approval yields Approved; explicit activation yields Active. Filled derives from allocation. Students apply only to eligible Active postings. Company cannot change after applications exist; capacity cannot fall below allocation. Location/modality/required hours and qualifications/skills/responsibilities are specified by the update; no deadline/program restrictions are invented. Material edits restart both approvals; unchanged saves preserve approvals. |
| Partnership BR-Q07 | Unapproved/future-start = Pending; end before today = Expired; approved date-valid agreement within inclusive 30 days of end = Expiring Soon, otherwise Active. Active/Expiring eligible. Existing placements retained after expiry; new acceptance/placement blocked when unavailable. |
| Capacity BR-Q08 | Non-terminated placements consume one slot, including Completed; Accepted applications reserve none. Creation rechecks atomically. Termination releases; no deletion/double decrement. Last-slot race tested. |
| Applications BR-Q09 | One application per student/opportunity, no withdrawals/reapply/reversal. Pending → Accepted or Rejected once; mandatory rejection reason. Receipt/id/domain guards prevent repeated decision effects. |
| Multiple placements BR-Q10 | At most one Ongoing placement per student and one placement per application; later nonoverlapping lifecycle possible via a different application after completion/termination. Controlled same-company Intern reassignment preserves history and the two obligations; submitted company evaluation freezes reassignment for the ongoing placement. |
| Hours BR-Q11 | One daily report per placement/date, positive finite hours ≤12, within placement dates and not future; fractional allowed. Only Intern Supervisor Approved hours count officially; rendered attendance/daily total shown separately. Approve/reject pending reports once with remarks; keep rejected attempts. Equal start/end dates allowed; required hours positive. Percent is approved/required×100, remaining clamped ≥0; overrun visible numerically. |
| Reporting BR-Q12 | Daily attendance plus linked weekly reports; legacy daily report remains as an alternative without overlap. a gap exceeding seven days since start/latest work date is a local reminder, not institutional attendance adjudication. Near completion =75%+ approved. Reporting window ends at placement end. |
| Grades BR-Q13 | Exactly one assigned faculty and company obligation; score 0–100 with comments, immutable Submitted state. No third/self evaluation, no weighted final grade or passing threshold. |
| Completion BR-Q14 | Coordinator marks Ongoing complete only when approved hours meet required, no pending reports or unreported attendance, frozen mandatory documents Approved and both evaluations Submitted. End date/grade pass threshold not prerequisites under demo policy. |
| Certificate BR-Q15 | Coordinator explicitly records unique synthetic number/date after eligible completion. Date between completion and today. No automatic issuance, PDF certificate generation, revocation or official authority claim. |
| Termination BR-Q16 | Coordinator terminates Ongoing with reason, preserves reports/evaluations/history and releases slot; no further reports/evaluations/completion on terminated placement. No extra Cancelled state. |
| Term/settings BR-Q17 | Academic-year strings and per-account default filter preference, not institutional term administration. Original seed 2026–2027; user can select/add appropriate year in maintenance. |
| Outputs/files/roles BR-Q18 | CSV and print; TXT/PDF/PNG/JPEG nonempty ≤5 MB real local Blobs; private scope simulated; no production scanning. The updated five-role interfaces are specified release scope; student self-evaluation remains excluded. Local reminders only, no email/SMS. |

Every production invariant, permission and relationship must be enforced again by the server/database, including idempotent duplicate prevention and transactional capacity. Browser-local data and client guards cannot protect data from their profile owner. No unresolved policy is silently claimed as owner-approved.

Engineering bounds are demonstration choices: capacity and required hours cannot exceed 10,000; daily report hours cannot exceed 12. Date-only comparisons use the UTC ISO calendar day, while audit timestamps display in the browser's locale. The receiving team must agree institutional timezone/calendar and maximum values before real integration.

## Verification clarifications

See D-033–040 for repaired demonstration engineering behavior. Fractional hours use a shared compensated sum with twelve significant digits and consistent forms; rendered hours include attendance once and the latest daily attempt; approved totals come from Approved reports (including migrated Reviewed history). Academic years require a consecutive pair; phone format requires five digits. These are demo guards rather than approved institutional maxima/precision/catalog rules. Reset can sign out before a failed database replacement but never intentionally reseeds during ordinary reads.

## Updated role, account and reporting policies

D-043–052 record these as demonstration assumptions, not approved institutional rules.

- Faculty pre-registration automatically assigns that student to the acting adviser. Only coordinators reassign; one current adviser per student. Reassignment conflicting with an ongoing placement is blocked. Historical closed placement/evaluator relations remain; old advisers cannot review new documents after reassignment.
- Pre-registration creates the existing linked account as Pending Activation, distinct from Deactivated. Invitation lifetime24 hours, reset 15minutes; both account-bound and single-use. Issuing a new request invalidates the earlier request of that purpose. Activation matches invitation, student number and email. Recovery cannot activate pending/deactivated accounts. Password policy8–128 characters, at least one letter and digit. Credentials are hashed using the existing demo verifier; this is not production password security. Credential changes revoke versioned sessions and outstanding requests.
- Legacy operational Company Supervisor accounts become Intern Supervisor without broader privileges. New company administrators are explicitly created by a coordinator; administrators create only own-company Intern accounts. They may edit ordinary company information but cannot approve/change MOAs. Active placement/evaluation history is never deleted by deactivation.
- Intern Supervisors decide only applications to assigned opportunities; relevant Before documents are visible for that review, unrelated student documents remain hidden. The updated PDF describes coordinator monitoring without explicitly revoking original coordinator decisions: the reversible demo retains coordinator oversight decisions through the same single terminal transition. Acceptance creates no placement. Capacity is consumed only by non-terminated placements, including completed ones; accepted applications reserve none.
- Approved posting activation requires both current approvals (or explicit legacy provenance), current company eligibility and an active assigned Intern Supervisor. Deactivation retains all records. Removing assignments preserves placement history. Inactive Interns with ongoing placements must be reassigned first; removing posting assignment does not silently transfer placed interns.
- Weekly reports cover1–7 calendar days within placement and through today. Selected unreported/rejected attendance determines hours. Daily attendance is positive≤12 hours/date; weekly totals can exceed12. A rejected weekly attempt releases entries for a replacement but preserves earlier report/decision history. Pending/approved entries cannot be reused. The latest daily alternative attempt supplies rendered hours; a replacement must reference the rejected report for the same placement/date. Attendance and daily alternatives cannot overlap.
- Faculty monitoring remarks are append-only records independent of supervisor state, remarks and approved hours. Missing-report flags use seven days as a local demonstration reminder, not an official attendance or reporting policy.
- Only Before mandatory definitions gate initial acceptance/placement. Placement creation freezes all currently mandatory phase IDs for completion; During/After obligations are completed later. New mandatory definitions do not retroactively invalidate an existing placement. Rejected reports do not add approved hours; pending reports/unreported attendance block completion.
- Exactly two evaluation obligations remain: one assigned faculty and one assigned Intern Supervisor. Explicit evaluation dates must be from placement start through today. Score0–100/comments remain a demo rubric, without pass threshold/weighted final grade. Pending obligation reassignment changes evaluator in-place and is audited; a submitted company evaluation is retained and blocks ongoing reassignment.

Institutional assignment cardinality/reassignment, coordinator override authority, phase eligibility wording, MOA thresholds, slot consumption, weekly attendance correction/report policy, grade rubric, completion and certificate authority still need owner/backend agreement. No UI policy is represented as an approved ERD rule.

## Final review clarifications

- Administrative activation or email changes revoke that account's existing demonstration session versions and unused activation/reset requests. Ordinary name, program or phone edits do not revoke sessions. This includes student, faculty and supervisor maintenance as well as Settings credential changes; it is not production authentication.
- Active posting state differs from application availability. Existing Active records may outlive MOA expiry; they remain unavailable for applications. Explicit activation requires the documented current approved MOA and active assigned Intern. Coordinator summaries retain both Active and Available counters. Filled derives from non-terminated placement allocation and is used consistently in directory, details, reports and CSV.
- Reports expose both pending approval stages, Approved, Active, Filled, Deactivated and Rejected. The existing Pending Approval filter groups both stages; the legacy programmatic Closed filter aliases Deactivated. This preserves report filtering without reinstating obsolete writable states.
- Ordinary student directories filter the student's recorded academic year. My Interns (`interns=true`) instead selects authorized students with placements in the selected placement year, so registration cohorts are not hidden. Student directory shows rendered and approved totals separately; `sort=hours` follows the original rendered-hours requirement, while `sort=approvedHours` retains approved ordering. Official completion still uses approved hours only.

## 2026-12-13 Backend field validation

For the new backend checks the Company Supervisor decides applications within their company. The Intern Supervisor reviews progress and submits the company evaluation. The updated frontend assigns placement completion to the Faculty Adviser. Earlier demo descriptions are historical. See [Supabase mapping](SUPABASE_MAPPING.md).
