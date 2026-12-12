# Revised interface content review

Reviewed against the complete **DASHBOARD CONTENTS** tab of [DSI – Interface Content (Revised)](https://docs.google.com/document/d/1fOQ9_Q3FxNCMhdCaRm2_Pw-WhUSD3WP63dXmSIno27s/edit?tab=t.ijzt3cpkdvh0#heading=h.vmaylk1b1h73), including the highlighted text, surrounding rows, comments, and the FOR LOGIC notes. The branch starts from `b2b3264f09db64cb861f920a5d73f48e1dbe0565`. The table groups the document rows by screen. Route paths are relative to `/dashboard` unless shown as public routes.

| Document section and screen | Route and source | Implementation or retained behavior |
| --- | --- | --- |
| Account · Login | Public `/`, `Login.tsx` | Email and password, password visibility, activation and reset links. |
| Account · Student Pre-Registration | `/students/create`, `/students/[id]/edit`, `/students/[id]`, `Students.tsx` | Adviser-only creation, editing, invitation, status, and deactivation. Student Number, Name, Program, Year Level, Section, and Email Address are the visible fields. The saved academic year is retained on edit and taken from the current workspace on creation. Year level and section are separate values. Saved labels such as `4-2` are displayed and saved as section `2` when the year level is fourth year. Section assignments and directory filters recognize the older label. |
| Account · Activation | Public `/activate`, `AccountAccess.tsx`, `service.ts`, `updates.ts` | Student number, registered email, and expiring temporary password, then password confirmation, then Update Information and final activation. The temporary password is the generated invitation code. The public link omits it. |
| Account · Forgot Password and Settings | Public `/forgot-password` and `/reset-password`, `/settings`, `AccountAccess.tsx`, `Settings.tsx` | Registered-email reset, new password confirmation, account information and editing, updated email, changed password, logout. |
| Student · Internship Opportunities | `/internships`, `/internships/[id]`, `Opportunities.tsx` | Browse eligible postings the student has yet to apply to, filter by Location, Modality, Required Hours, and Program, show details and opening capacity, and link to the company profile and MOA dates/state. Apply checks the eligibility rules. |
| Student · My Profile and Internship Requirements | `/students/[id]`, `/requirements`, `/requirements/submissions/[id]`, `Students.tsx`, `Requirements.tsx` | Placement status and current company, profile completion, adviser, settings, phased requirement lists, document actions, completion and resubmission. |
| Student · My Applications | `/applications`, `/applications/[id]`, `Applications.tsx` | Submission date, status, details, and recorded decision history with remarks. Applied postings remain accessible through application history. |
| Student · My Internship Placement and Progress | `/placements/[id]`, `/progress`, `/progress/weekly/create`, `/attendance`, `Placements.tsx`, `Progress.tsx`, `Attendance.tsx` | Placement identity, company and supervisor, hours, percentage, dates, status, weekly reporting, attendance, approvals and remarks. |
| Student · Internship Evaluation | `/evaluations`, `/evaluations/[id]`, `Evaluations.tsx` | Separate student feedback for Faculty Adviser and HTE, alongside the existing assessment view. Student views receive grades only for completed placements. Feedback uses written comments pending an approved rubric. |
| Coordinator · Dashboard Overview | `/`, `Dashboard.tsx` | Active companies and expired MOAs, ongoing applications (Pending), active opportunities, ongoing placements, completed internships. Each metric uses the linked filtered data. |
| Coordinator · Opportunity Management | `/internships`, `/internships/[id]`, `Opportunities.tsx`, `PostingControls.tsx` | Monitor offerings and slots, review company submissions, record remarks and manage status. |
| Coordinator · Company Management and Faculty Management | `/partners`, `/partners/[id]`, `/faculty`, `/faculty/[id]`, `Partners.tsx`, `Faculty.tsx` | Company registration and record review, Company Account Status and MOA Status, expiry-based partnership pause, faculty accounts and cohort-specific section assignments. |
| Coordinator · Internship Monitoring | `/applications`, `/placements`, `/progress`, `Applications.tsx`, `Placements.tsx`, `Progress.tsx` | Application and placement search, records, company and supervisor decision history, existing placements, hours, reports, approvals, and completion. |
| Adviser · Overview and Student Management | `/`, `/students`, `/students/[id]`, `RoleDashboard.tsx`, `Students.tsx` | The six dashboard metrics, assigned students and company filter, explicit Placement Status filter, academic profile, document review, application history and placement details. |
| Adviser · Progress Monitoring and Student Evaluation | `/progress?view=reports`, `/placements/[id]`, `/evaluations`, `ProgressReports.tsx`, `Placements.tsx`, `Evaluations.tsx` | Company-filtered student-submitted activities, hours, dates, supervisor decisions and remarks, adviser placement completion, and evaluation submission/history. |
| Company OJT Coordinator / Company OJT Supervisor · Dashboard Overview, Company Profile | `/`, `/partners/[id]`, `RoleDashboard.tsx`, `Partners.tsx` | Company-only postings, assignments, intern and supervisor counts, application aggregates, MOA state/date, and company contact edits. Assigned opportunities are those with at least one supervisor assignment. |
| Company OJT Coordinator / Company OJT Supervisor · Internship Posting and Supervisor-Intern Management | `/internships`, `/internships/[id]`, `/partners/[id]#supervisors`, `Opportunities.tsx`, `PostingControls.tsx`, `Partners.tsx` | Posting fields including Accepted Program, company submission to coordinator, posting activation and status, supervisor accounts and assignments. Existing company review remains a separate internal posting stage. |
| Company OJT Coordinator / Company OJT Supervisor · Application Management | Company totals on `/`, list and decisions at `/applications` and `/applications/[id]` | The company role reviews and decides applications to its own postings. Applicant and academic details, Before Internship submissions, remarks, status, dates, and decision history are available to the company reviewer. |
| Intern Lead / Internship Supervisor · Overview, Supervisor Profile and My Interns | `/`, `/partners/[id]/supervisors/[supervisorId]`, `/students?interns=true`, `RoleDashboard.tsx`, `Partners.tsx`, `Students.tsx` | Five dashboard metrics, assigned opportunities and interns, contact updates, placement details, date and hours progress, evaluation status and Hours Completion approval. |
| Intern Lead / Internship Supervisor · Progress Management and Student Evaluation | `/progress?view=reports`, `/progress/reports/[id]`, `/evaluations`, `Progress.tsx`, `Evaluations.tsx` | Assigned report review, approve/reject with remarks and history, and company evaluation creation and submission. |
| FOR LOGIC · Applications, reports, grading and reminders | `commands.ts`, `updates.ts`, `rules.ts`, `RoleDashboard.tsx` | Before Internship approval at initial submission, active posting and duplicate guards, student report date and hours guards, rejected report correction history, locked submitted evaluations, grade suppression, and local current-week and pending-review reminders. The browser demo has no email delivery integration. |

Existing completed placements remain complete after the update. For an ongoing placement, hours approval belongs to the assigned Internship Supervisor, and final placement completion belongs to the assigned Faculty Adviser. Existing completion prerequisites still apply. Faculty Advisers choose a Grade from the supplied scale, including INC (Incomplete), W (Withdrawn), and D (Dropped). The three letter marks have no percentage equivalent. The Adviser dashboard shows marks only and converts earlier percentages using the supplied bands. Scores below 65 have no equivalent in the supplied table. Company submissions still record performance scores on a 0–100 scale. Optional company grouping uses the existing Company filter.

Partnership expiry blocks posting activation, new applications and new placements through the existing eligibility rules. Existing records remain accessible by their assigned roles. The separate status labels distinguish operational pause from the MOA state. The student company profile shows the MOA status, dates, and any authorized PDF the Coordinator has saved. The public demo includes no real MOA documents.

## Application Management ownership

The Company OJT Coordinator or Company OJT Supervisor is the company account represented by `Company Supervisor` in the domain. The school OJT Coordinator monitors applications and creates placements from accepted applications. The Internship Supervisor retains existing assigned record visibility and manages intern progress and evaluations. Only the associated company role can record a new accept or reject decision. Decision history preserves its original reviewers.

## Previous interface revision verification

| Check | Result |
| --- | --- |
| `npm run typecheck` and `npm run lint` | Passed. |
| `npm test` | 135 passed across 12 unit, component, and integration suites. |
| `npm run build` | Production build passed. |
| `npm run test:e2e` | 53 passed in the full desktop and mobile Chromium run. One pre-existing password-control test still opened the old single-step activation screen. Its setup was updated to create an invitation and advance to the new password step. The targeted rerun passed against the same production build, covering the remaining test. |

The five-role screen audit checks the dashboard and feature routes against the table above. The browser workflows also exercise account invitation and activation, phased requirement review, the application gate and browse exclusion, report rejection and resubmission, both completion approvals, MOA upload and student retrieval, and responsive navigation. Service tests check rejected application attempts, scoped grades and feedback, and section assignment permissions.

## Application Management verification

TypeScript, lint, the production build, and all 135 native tests passed. Eight Chromium tests passed in the targeted regression run. The remaining lifecycle test passed on rerun after waiting for the supervisor account save before moving to the posting form.

## Adviser grade verification

TypeScript, lint, production build, and 137 native tests passed. Three affected Chromium workflows passed on the first run. The independent lifecycle also passed after its report assertion was updated to check that the company score and adviser grade are reported separately.

## Combined design preview

The preview starts from the deployed design branch `integration/final-deploy` at `cea2890` and brings in the revised workflows through `de429a9`. The combined branch is `integration/revised-interface-preview`. It uses synthetic records in browser storage.

The production build, TypeScript, and 139 native tests passed. ESLint reported two existing image-element warnings. Ten targeted Chromium checks passed across the main run and isolated reruns. They covered all five demo roles, responsive navigation and accessibility checks, account activation and recovery, company decisions, MOA PDFs, student reports, evaluations, and placement completion. These checks were run by the preview implementer.

The preview Settings screen uses the workspace header as its sign-out control. Edit Account Information spans both columns on desktop. The authentication browser check verifies exactly one sign-out button on Settings, successful logout, and a sign-in prompt when reopening the protected workspace.

The preview uses the deployed sidebar labels for existing destinations. The new company-side application tab is named Applications. The student directory filter is labeled Status and uses the existing placement values. Sidebar rows size to their labels so wrapped text stays inside its own row.

For the letter-mark update, the production build, typecheck, and 142 native tests passed. Chromium saved and reloaded all three marks on the Adviser form, and the five-role lifecycle passed with a numeric Adviser grade. Evaluation report tests confirmed that letter marks appear in the Grade column.

The dashboard heading for the company-side coordinator role is Company Supervisor Dashboard, matching the role label in the header. My company is the current page when opening the company profile or following the Intern Supervisor Management shortcut to its supervisors section.

The Intern Supervisor dashboard heading is Intern Supervisor Dashboard. The sidebar matches the preferred Company Supervisor preview update.
