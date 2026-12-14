# Final development and handover status

## Backend function reconciliation

Local registration and posting wrappers now use the deployed integer results. Five app-specific functions remain absent on the hosted project. See [function inventory](SUPABASE_MAPPING.md#backend-function-reconciliation).

## Direct catalog review, 13 December 2026

Direct TLS catalog access verified. See DATABASE_ALIGNMENT.md for deployed policy, trigger and function findings. Hosted writes remain disabled and the local wrappers have not been applied.

## 17-table database alignment

The [database review](DATABASE_ALIGNMENT.md) records the current 17-table model. Student and company transactions remain staging drafts. Application eligibility and decisions have read-only server checks. Hosted activation, writes and migration remain unverified.

Atmospheric refinement continues Neon Bloom on `frontend/intrack-phase1`, with a new sign-in composition and refined coordinator overview, student directory, and settings. [Design and verification](INTRACK_DESIGN.md#atmospheric-refinement)

Neon Bloom is the current design on `frontend/intrack-phase1`. The accepted Phase 1–5 implementation is preserved in local checkpoint `3716678`. [Design and verification](INTRACK_DESIGN.md#neon-bloom)

INtrack Phase 5 consolidates theme customization and completes the planned browser-local frontend refinement. [Design reference and verification](INTRACK_DESIGN.md)

INtrack Phase 4 integrates cross-role handoffs and contextual record navigation. [Phase 4 design and verification](INTRACK_DESIGN.md#phase-4-cross-role-workflows)

INtrack Phase 3 updates the supporting modules and administrative experience. [Phase 3 design and verification](INTRACK_DESIGN.md#phase-3-supporting-modules)

INtrack Phase 2 updates the seven core workflow screens on `frontend/intrack-phase1`. See the [design and verification reference](INTRACK_DESIGN.md#phase-2-workflow-screens).

The `frontend/intrack-phase1` working branch now includes the role dashboards, student journey, and directory redesign. See the [INtrack design reference](INTRACK_DESIGN.md) for scope and verification.

The INtrack working branch has a separate [Phase 1A and 1B milestone record](INTRACK_PHASE1_FOUNDATION.md) for the visual audit, changes, and verification.

Current revised Google Doc scope and verification are recorded in [Revised interface content review](REVISED_INTERFACE_CONTENT.md). The evidence below refers to the earlier release.

Current presentation candidate: **PASS for targeted refinement and regression checks**, `frontend/reference-refinement`, tested application/test commit `ceb64b7fc8647155993ada3ec67b42548dadf6b7`, based on preserved `frontend/interface-update` at `e9028f9`. Lint, TypeScript, production build, 132 native and 52 browser tests pass. See [UI_REFERENCE_REFINEMENT.md](UI_REFERENCE_REFINEMENT.md) for targeted visual/password changes and newly executed regression evidence. Localhost:3000 serves this refinement; optimized localhost:3001 remains untouched. The original functional certification/history below retains its original scope and commit attribution.

**PASS for verified browser-local front-end handover.** Final tested application/test candidate 59a5a5f5210c5803f14bda7fca9a0499cbd4ff0e, branch frontend/interface-update. Final repository HEAD is a later documentation/evidence commit. Originally reviewed 3698d8d; first findingsa3e370f; first repairs 54e9a11/test correctionfef06b8; additional report finding656b7b0; report repair 59a5a5f. Six medium findings Fixed, none open; no critical/high found. All original 16 findings VERIFIED FIXED at tested boundaries.

Final clean gates actually pass: npm ci --ignore-scripts --no-audit --no-fund (427 packages), lint, typecheck, 130/130 native (55 unit/5 component/70 integration, 10 files), production build, 49/49 production browser (46 desktop/3 mobile, 0 failed/skipped/flaky). Separate production 10 checks and 7-step company-admin reassignment/review/evaluation/freeze journey pass with 0 page errors. Exact outputs and failures-before-repairs: TEST_REPORT/evidence/final-review. No old tests removed; original 120/43 retained plus 10/6 new. Application/config/package/lock remain identical to the tested candidate after documentation updates.

Both specifications fully reconciled; 131 IDs (126 scoped PASS, 1 external institutional-provisioning BLOCKED, 4 excluded) and 42 delta rows retained. Genuine5daa83a version-one fixture upgrades without reset, preserves IDs/credentials/files/hours/evaluations and supports explicit administrator provisioning. Five-role permissions, phased requirements, posting/report states, attendance/weekly approval, separate remarks and 2 evaluation obligations operate through shared persistence. No backend or unrelated features.

The final review instruction supersedes postponement, but this same root session retains implementation history and authored repairs; fresh-context/personnel independence remains UNVERIFIED. Exact approved ERD/API compatibility is UNVERIFIED. Production backend/database/security certification NOT APPLICABLE. Institutional policy assumptions remain explicit. No further feasible required implementation is pending in the verified operating scope; no claim of exhaustive defect absence.

Main unchanged at2d846774c6dfbc61d675331145bd7b82b301e5a4; both owner PDFs unchanged/untracked; no push/merge/force-push. README/HANDOVER contain launch/accounts/activation/upgrade/reset/backend replacement. FINAL_RELEASE_REVIEW contains the bounded verdict. Publish only when separately authorized using the prepared command.

## 2026-12-13 Supabase identity check

Linked 13 synthetic Auth UUIDs to public.users, including three faculty mappings under synthetic college and department SYN. Rotated passwords, signed out globally and banned the inactive student. Local credentials in ignored .env.supabase-test.json must stay private. Run node --env-file=.env.local scripts/supabase-identities.mjs for a read-only comparison.

## 2026-12-13 Validation planning

Validation design precedes further data work. Existing synthetic links remain unchanged. See the [validation plan](VALIDATION_PLAN.md).

## 2026-12-13 Backend field validation

The read-only validation endpoint supports 16 command forms. The portal still runs the demo service. See [Supabase mapping](SUPABASE_MAPPING.md).

## 2026-12-13 Shared authentication and coordinator preview

Shared Auth and Coordinator are partially implemented. The opt-in portal supports role verification and coordinator requirement review. All five roles have checklists. See the [role checklist](ROLE_INTEGRATION.md).

## 2026-12-13 Shared dashboard integration

Integrated the coordinator requirements catalog and validation with the existing dashboard routes in supabase-auth mode. Demo remains the default.

## 2026-12-13 Student activation

The student activation wizard at /activate is shared between the demonstration and Supabase modes. Hosted activation remains validation only.

## Faculty validation and recovery links

Local Supabase mode supports Coordinator faculty reads, department lookup and server validation. Database integrity checks run locally in PGlite. Hosted schema changes and faculty writes remain pending.

## Faculty transactions and student preregistration

The local branch includes faculty transactions and UI controls guarded by a server flag. Student preregistration has read-only server validation. See SUPABASE_MAPPING.md for staging prerequisites. Hosted writes remain disabled.

## Student directory and synthetic activation

Student directory, Faculty Adviser preregistration and the synthetic activation candidate are wired locally. Hosted writes remain off. See SUPABASE_MAPPING.md for migration dependencies and the staging checklist.

## Company management and posting permissions

Company management is implemented locally in the Supabase workspace. The dashboard reads the original schema by default. Synthetic writes require a separately reviewed migration. No hosted records or grants were changed.

## Student number rehearsal on 13 December 2026

Local student-number migration and joint install rehearsal passed. Hosted schema and write flags remain unchanged. See DATABASE_ALIGNMENT.md for scope.

## Hosted deployment on 13 December 2026

Shared mock Supabase migration committed. All five PostgreSQL RPCs are installed. Hosted UI and end-to-end Auth testing remain separate.

## Connected Coordinator verification on 13 December 2026

Local Supabase mode now enables faculty writes and synthetic partner and student modes. Coordinator browser writes and access checks passed against the shared mock database. No Vercel configuration changed.

## Faculty and student verification on 13 December 2026

The local portal on port 3172 passed the live section, registration, activation and Student login flow on the shared mock database. The student workspace still shows a verified-role placeholder. Vercel has not been updated.

## Student dashboard on 14 December 2026

The local Student portal now displays a scoped profile, phased requirements, program openings and application history. Synthetic upload, replacement and pending application submission passed live testing. The other dashboard modules remain outside this phase. Only student@example.test received a retained synthetic enrollment, in BSIT year 4 section T95816 with adviser SYN-F002.

## Review workflows on 14 December 2026

Faculty requirement review and Company Supervisor application decisions are available in the local build on port 3175. The shared mock database functions and synthetic company link are installed. No Vercel deployment or Git push was performed.

## Internship placements on 14 December 2026

Placement creation, role-scoped status and hours, and Coordinator termination are available on the local frontend at port 3176. No Vercel deployment or Git push was performed. Attendance entry and final hours approval remain separate work.

## Daily attendance on 14 December 2026

The local Supabase portal connects daily attendance and assigned supervisor reviews to the shared mock database. The demo enrollment alone does not enable time entry. An active placement is required. Weekly reports, adviser remarks and final hours approval remain separate work. Vercel was unchanged in this phase.

## Weekly progress reports on 14 December 2026

Weekly reports are connected in the local Supabase portal. Open Weekly reports from daily attendance. Submission, correction, supervisor decisions, adviser remarks, history and coordinator monitoring use the shared mock database. The local build runs on port 3178. Vercel was unchanged during this phase.

## Evaluations and internship completion on 14 December 2026

Connected evaluation, final hours approval, placement completion and certificate tracking are available at `/dashboard/evaluations` in the local preview on port 3180. The shared mock has the database functions. Vercel is unchanged. The retained enrollment has no placement, so an empty list is expected.

## Dashboards and reporting on 14 December 2026

The local Supabase preview on port 3181 connects all five dashboard summaries and coordinator reports. Students, Industry Partners, Opportunities, Applications, Placements, Progress and Evaluations can be generated, filtered, printed and downloaded as CSV. The shared mock has the analytics SQL. This phase did not change Vercel.

## Workspace and session verification on 14 December 2026

Local Supabase preview on port 3186 includes account settings, password changes, reminders, supervisor navigation and session validation. GitHub integration/final-deploy and Vercel production both reported c48c621. The candidate remains uncommitted on integration/supabase. No push, production configuration change or Vercel deployment occurred.

## Supabase release candidate on 14 December 2026

The five-role integration is ready for shared mock deployment via integration/final-deploy. Both builds passed. Connected Settings now supports display preferences, login start page and an authenticated email change request.

## Shared mock seed on 14 December 2026

The shared project now has a connected synthetic dataset. See SHARED_MOCK_DATA.md for test logins, activation expiry and the lifecycle examples.

## Revised dashboard content on 14 December 2026

The local connected build now uses shared profile names, role-specific dashboards, student phase and opportunity filters, private student downloads, adviser placement filters and linked application history. See DASHBOARD_CONTENT_REVIEW.md for the PDF comparison and remaining workflow gaps.
