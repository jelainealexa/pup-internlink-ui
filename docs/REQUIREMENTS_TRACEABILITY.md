# Current requirements traceability

## Backend function reconciliation

RPC signature and permission checks are covered by tests/unit/functionContracts.test.ts. Student and company rollback tests now simulate wrong return IDs. Faculty integration fixtures supply the existing composite user-role key, foreign keys and section uniqueness. See [function inventory](SUPABASE_MAPPING.md#backend-function-reconciliation).

## Direct catalog review, 13 December 2026

See tests/integration/catalogReview.test.ts, tests/unit/catalogConnection.test.ts and tests/unit/databaseAlignment.test.ts for catalog metadata, TLS targeting, rollback and validation checks. Live catalog findings are recorded in DATABASE_ALIGNMENT.md.

## 17-table database alignment

Map PDF pages 1 through 8 using [the database review](DATABASE_ALIGNMENT.md). Tests cover coordinator assignment of empty sections, RPC parameter mapping, full identifiers, supervisor scope, program codes, available slots, application prerequisites and daily versus weekly hours. See tests/unit/databaseAlignment.test.ts, tests/unit/partnerRoutes.test.ts, tests/integration/companyManagement.test.ts, tests/integration/facultyWrite.test.ts, tests/integration/studentRegistration.test.ts and tests/e2e/portal.spec.ts.

The [atmospheric refinement](INTRACK_DESIGN.md#atmospheric-refinement) updates the presentation of existing program metrics, credentials, settings and directory fields under their existing workflow contracts.

The [Neon Bloom redesign](INTRACK_DESIGN.md#neon-bloom) changes the student information hierarchy and shared presentation while retaining the existing workflow contracts and scoped records.

The [Phase 5 verification](INTRACK_DESIGN.md#phase-5-frontend-refinement) covers the final theme and interaction changes alongside both existing browser lifecycle scenarios.

The [Phase 4 cross-role update](INTRACK_DESIGN.md#phase-4-cross-role-workflows) exercises existing application, placement, attendance, report, requirement, evaluation, and completion guards through their normal routes.

The [Phase 3 supporting-module update](INTRACK_DESIGN.md#phase-3-supporting-modules) retains the existing relationship, posting, approval, reporting, preference, and account-access requirements.

The [Phase 2 workflow update](INTRACK_DESIGN.md#phase-2-workflow-screens) retains the existing workflow requirements and enforcement. Its record navigation and presentation checks have separate evidence.

The [INtrack design reference](INTRACK_DESIGN.md) records the Phase 1 presentation changes. The existing role, placement, hours, and directory requirements retain their query and record scope.

The [INtrack Phase 1 milestone record](INTRACK_PHASE1_FOUNDATION.md) maps the presentation changes to the approved design brief and records current checks. The historical requirement verdicts below retain their tested commit.

Current revised Google Doc scope and verification are recorded in [Revised interface content review](REVISED_INTERFACE_CONTENT.md). The evidence below refers to the earlier release.

Final tested application/test commit `59a5a5f5210c5803f14bda7fca9a0499cbd4ff0e`. **131 IDs: 126 bounded demonstration PASS, 1 external provisioning-policy BLOCKED, 4 NOT APPLICABLE.** Original 94 IDs and 37 appended IDs retained; five IU delta rows reuse existing requirements. All entries were reconciled against both complete PDFs, source and executed regression evidence. Six final findings required focused repair; prior PASS labels were not accepted without challenge.

Description, acceptance criteria, dependencies and historical baseline: [REQUIREMENTS](REQUIREMENTS.md) and [canonical inventory](evidence/requirements-inventory.json). Original-versus-repaired row assessments: [final requirements review](evidence/final-review/requirements-review.json). Actual 130-native/49-browser results, production checks and failures-before-repair: [TEST_REPORT](TEST_REPORT.md). Source/backend limitations and same-session independence disclosure: [FINAL_RELEASE_REVIEW](FINAL_RELEASE_REVIEW.md). Exact backend compatibility and fresh-context/personnel independence remain UNVERIFIED; AUTH-004 requires institutional agreement only. The scoped PASS rows do not certify either.

| ID | Specification | Implementation | Scoped verdict | Executed test files / finding repair |
| --- | --- | --- | --- | --- |
| AUTH-001 | PDF p.1 | app/features/Login.tsx; app/lib/service.ts; app/components/Workspace.tsx | PASS | tests/e2e/auth.spec.ts; tests/integration/services.test.ts (credentials, scope, expiry, mode isolation) |
| AUTH-002 | PDF pp.1,20 | app/features/Login.tsx; app/lib/service.ts; app/components/Workspace.tsx | PASS | tests/e2e/auth.spec.ts; tests/integration/services.test.ts (credentials, scope, expiry, mode isolation) |
| AUTH-003 | PDF p.1 login boundary; user Task 6 | app/features/Login.tsx; app/lib/service.ts; app/components/Workspace.tsx | PASS | tests/e2e/auth.spec.ts; tests/integration/services.test.ts (credentials, scope, expiry, mode isolation) |
| AUTH-004 | PDF pp.1,7; user Task 7 | app/features/Login.tsx; app/lib/service.ts; app/components/Workspace.tsx | BLOCKED | tests/e2e/auth.spec.ts; tests/integration/services.test.ts (credentials, scope, expiry, mode isolation); tests/integration/interface-update.test.ts; tests/e2e/interface-update.spec.ts |
| NAV-001 | PDF p.1 | app/components/Workspace.tsx; app/components/ui.tsx; app/features/PortalPage.tsx; app/dashboard/**/page.tsx | PASS | tests/e2e/smoke.spec.ts; tests/e2e/maintenance.spec.ts (valid/invalid routes, URL filters, back/forward) |
| NAV-002 | PDF pp.2,5,12,21-22 | app/components/Workspace.tsx; app/components/ui.tsx; app/features/PortalPage.tsx; app/dashboard/**/page.tsx | PASS | tests/e2e/smoke.spec.ts; tests/e2e/maintenance.spec.ts (valid/invalid routes, URL filters, back/forward) |
| NAV-003 | User Tasks 3,6 | app/components/Workspace.tsx; app/components/ui.tsx; app/features/PortalPage.tsx; app/dashboard/**/page.tsx | PASS | tests/e2e/smoke.spec.ts; tests/e2e/maintenance.spec.ts (valid/invalid routes, URL filters, back/forward) |
| DSH-001 | PDF pp.1-2 (unfinished/recommended) | app/features/Dashboard.tsx; app/lib/rules.ts | PASS | tests/e2e/maintenance.spec.ts; tests/e2e/lifecycle.spec.ts; tests/e2e/smoke.spec.ts; tests/unit/rules.test.ts (derived totals); tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-03 |
| DSH-002 | PDF p.2 (recommended) | app/features/Dashboard.tsx; app/lib/rules.ts | PASS | tests/e2e/maintenance.spec.ts; tests/e2e/lifecycle.spec.ts; tests/e2e/smoke.spec.ts; tests/unit/rules.test.ts (derived totals) |
| DSH-003 | PDF pp.2,21-22 | app/features/Dashboard.tsx; app/lib/rules.ts | PASS | tests/e2e/maintenance.spec.ts; tests/e2e/lifecycle.spec.ts; tests/e2e/smoke.spec.ts; tests/unit/rules.test.ts (derived totals); tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-02, FR-03 |
| DSH-004 | PDF p.2 (recommended) | app/features/Dashboard.tsx; app/lib/rules.ts | PASS | tests/e2e/maintenance.spec.ts; tests/e2e/lifecycle.spec.ts; tests/e2e/smoke.spec.ts; tests/unit/rules.test.ts (derived totals) |
| STU-001 | PDF pp.3-5 | app/features/Students.tsx; app/lib/commands.ts (student.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (account sync/uniqueness/persistence); tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-05 |
| STU-002 | PDF p.3 | app/features/Students.tsx; app/lib/commands.ts (student.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (account sync/uniqueness/persistence) |
| STU-003 | PDF p.3 | app/features/Students.tsx; app/lib/commands.ts (student.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (account sync/uniqueness/persistence) |
| STU-004 | PDF p.3 | app/features/Students.tsx; app/lib/commands.ts (student.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (account sync/uniqueness/persistence); tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-05 |
| STU-005 | PDF pp.3-4 | app/features/Students.tsx; app/lib/commands.ts (student.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (account sync/uniqueness/persistence) |
| STU-006 | PDF pp.3-4 | app/features/Students.tsx; app/lib/commands.ts (student.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (account sync/uniqueness/persistence) |
| STU-007 | PDF p.3 | app/features/Students.tsx; app/lib/commands.ts (student.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (account sync/uniqueness/persistence) |
| STU-008 | PDF pp.4-5,21-22 | app/features/Students.tsx; app/lib/commands.ts (student.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (account sync/uniqueness/persistence) |
| STU-009 | PDF p.3 (explicitly optional) | app/features/Students.tsx; app/lib/commands.ts (student.save) | NOT APPLICABLE | Scope reconciliation; see BUSINESS_RULES and HANDOVER. Not claimed as implemented full expansion/backend. |
| PAR-001 | PDF pp.5-6 (recommended columns) | app/features/Partners.tsx; app/lib/commands.ts (company.save/supervisor.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (MOA boundaries) |
| PAR-002 | PDF pp.5-6,21 | app/features/Partners.tsx; app/lib/commands.ts (company.save/supervisor.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (MOA boundaries) |
| PAR-003 | PDF p.6,23 scenario B | app/features/Partners.tsx; app/lib/commands.ts (company.save/supervisor.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (MOA boundaries) |
| PAR-004 | PDF p.6 | app/features/Partners.tsx; app/lib/commands.ts (company.save/supervisor.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (MOA boundaries) |
| PAR-005 | PDF pp.7-8,22 | app/features/Partners.tsx; app/lib/commands.ts (company.save/supervisor.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (MOA boundaries) |
| PAR-006 | PDF pp.7-8 | app/features/Partners.tsx; app/lib/commands.ts (company.save/supervisor.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (MOA boundaries) |
| PAR-007 | PDF p.7 | app/features/Partners.tsx; app/lib/commands.ts (company.save/supervisor.save) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (MOA boundaries) |
| REQ-001 | PDF p.8 | app/features/Requirements.tsx; app/lib/commands.ts (requirement/submission commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (Blob bytes/reviews/attempts) |
| REQ-002 | PDF pp.8-9 | app/features/Requirements.tsx; app/lib/commands.ts (requirement/submission commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (Blob bytes/reviews/attempts) |
| REQ-003 | PDF p.9 | app/features/Requirements.tsx; app/lib/commands.ts (requirement/submission commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (Blob bytes/reviews/attempts) |
| REQ-004 | PDF p.9 | app/features/Requirements.tsx; app/lib/commands.ts (requirement/submission commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (Blob bytes/reviews/attempts) |
| REQ-005 | PDF pp.9-10 | app/features/Requirements.tsx; app/lib/commands.ts (requirement/submission commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (Blob bytes/reviews/attempts) |
| REQ-006 | PDF p.10 | app/features/Requirements.tsx; app/lib/commands.ts (requirement/submission commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (Blob bytes/reviews/attempts) |
| REQ-007 | User Task 7; PDF pp.9-10 does not specify | app/features/Requirements.tsx; app/lib/commands.ts (requirement/submission commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (Blob bytes/reviews/attempts) |
| REQ-008 | PDF p.23 diagram; pp.9-10 | app/features/Requirements.tsx; app/lib/commands.ts (requirement/submission commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/e2e/maintenance.spec.ts; tests/integration/services.test.ts (Blob bytes/reviews/attempts) |
| OPP-001 | PDF pp.10-11 | app/features/Opportunities.tsx; app/lib/commands.ts (opportunity commands); app/lib/rules.ts | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts |
| OPP-002 | PDF p.11 | app/features/Opportunities.tsx; app/lib/commands.ts (opportunity commands); app/lib/rules.ts | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts |
| OPP-003 | PDF p.11 (approval conditional) | app/features/Opportunities.tsx; app/lib/commands.ts (opportunity commands); app/lib/rules.ts | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts; tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-04 |
| OPP-004 | PDF pp.11-12,22 | app/features/Opportunities.tsx; app/lib/commands.ts (opportunity commands); app/lib/rules.ts | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts |
| OPP-005 | PDF pp.10-11,14 | app/features/Opportunities.tsx; app/lib/commands.ts (opportunity commands); app/lib/rules.ts | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/maintenance.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts |
| OPP-006 | Existing opportunity UI; user scope constraint | app/features/Opportunities.tsx; app/lib/commands.ts (opportunity commands); app/lib/rules.ts | NOT APPLICABLE | Scope reconciliation; see BUSINESS_RULES and HANDOVER. Not claimed as implemented full expansion/backend. |
| APP-001 | PDF pp.12-13 | app/features/Applications.tsx; app/lib/commands.ts (application commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (decision/history/eligibility) |
| APP-002 | PDF pp.12-13,22 | app/features/Applications.tsx; app/lib/commands.ts (application commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (decision/history/eligibility) |
| APP-003 | PDF pp.13-14,23 | app/features/Applications.tsx; app/lib/commands.ts (application commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (decision/history/eligibility) |
| APP-004 | PDF p.14,23 | app/features/Applications.tsx; app/lib/commands.ts (application commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (decision/history/eligibility) |
| APP-005 | PDF p.14 | app/features/Applications.tsx; app/lib/commands.ts (application commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (decision/history/eligibility) |
| APP-006 | PDF p.23 flow diagram | app/features/Applications.tsx; app/lib/commands.ts (application commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (decision/history/eligibility) |
| PLC-001 | PDF pp.14-15 | app/features/Placements.tsx; app/lib/commands.ts (placement/certificate commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (duplicate/last-slot race/termination); tests/unit/rules.test.ts |
| PLC-002 | PDF pp.15-16 | app/features/Placements.tsx; app/lib/commands.ts (placement/certificate commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (duplicate/last-slot race/termination); tests/unit/rules.test.ts |
| PLC-003 | PDF p.16 | app/features/Placements.tsx; app/lib/commands.ts (placement/certificate commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (duplicate/last-slot race/termination); tests/unit/rules.test.ts |
| PLC-004 | PDF pp.10,14,16 | app/features/Placements.tsx; app/lib/commands.ts (placement/certificate commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (duplicate/last-slot race/termination); tests/unit/rules.test.ts |
| PLC-005 | PDF p.16 | app/features/Placements.tsx; app/lib/commands.ts (placement/certificate commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (duplicate/last-slot race/termination); tests/unit/rules.test.ts |
| PLC-006 | PDF p.17,22-23 | app/features/Placements.tsx; app/lib/commands.ts (placement/certificate commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (duplicate/last-slot race/termination); tests/unit/rules.test.ts |
| PLC-007 | PDF p.17,23 | app/features/Placements.tsx; app/lib/commands.ts (placement/certificate commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (duplicate/last-slot race/termination); tests/unit/rules.test.ts |
| PLC-008 | PDF pp.14-15 status; user Task 7 | app/features/Placements.tsx; app/lib/commands.ts (placement/certificate commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/guards.spec.ts; tests/integration/services.test.ts (duplicate/last-slot race/termination); tests/unit/rules.test.ts |
| PRG-001 | PDF pp.17-19 | app/features/Progress.tsx; app/lib/rules.ts; app/lib/commands.ts (report commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/smoke.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (hours/reporting gaps) |
| PRG-002 | PDF pp.18-19 | app/features/Progress.tsx; app/lib/rules.ts; app/lib/commands.ts (report commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/smoke.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (hours/reporting gaps) |
| PRG-003 | PDF p.18 | app/features/Progress.tsx; app/lib/rules.ts; app/lib/commands.ts (report commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/smoke.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (hours/reporting gaps) |
| PRG-004 | PDF p.19 | app/features/Progress.tsx; app/lib/rules.ts; app/lib/commands.ts (report commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/smoke.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (hours/reporting gaps) |
| PRG-005 | PDF p.19 | app/features/Progress.tsx; app/lib/rules.ts; app/lib/commands.ts (report commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/smoke.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (hours/reporting gaps) |
| PRG-006 | PDF p.23 diagram; pp.18-19 | app/features/Progress.tsx; app/lib/rules.ts; app/lib/commands.ts (report commands) | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/smoke.spec.ts; tests/integration/services.test.ts; tests/unit/rules.test.ts (hours/reporting gaps) |
| EVA-001 | PDF pp.19-20 | app/features/Evaluations.tsx; app/lib/commands.ts (evaluation.submit); app/lib/rules.ts | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/auth.spec.ts; tests/unit/rules.test.ts (assigned/duplicate/invalid grade) |
| EVA-002 | PDF pp.19-20,22 | app/features/Evaluations.tsx; app/lib/commands.ts (evaluation.submit); app/lib/rules.ts | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/auth.spec.ts; tests/unit/rules.test.ts (assigned/duplicate/invalid grade) |
| EVA-003 | PDF p.20 | app/features/Evaluations.tsx; app/lib/commands.ts (evaluation.submit); app/lib/rules.ts | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/auth.spec.ts; tests/unit/rules.test.ts (assigned/duplicate/invalid grade) |
| EVA-004 | PDF p.20 | app/features/Evaluations.tsx; app/lib/commands.ts (evaluation.submit); app/lib/rules.ts | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/auth.spec.ts; tests/unit/rules.test.ts (assigned/duplicate/invalid grade) |
| EVA-005 | PDF pp.19-20,23 diagram | app/features/Evaluations.tsx; app/lib/commands.ts (evaluation.submit); app/lib/rules.ts | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/auth.spec.ts; tests/unit/rules.test.ts (assigned/duplicate/invalid grade) |
| RPT-001 | PDF pp.20-21 | app/features/Reports.tsx; app/lib/reporting.ts | PASS | tests/e2e/smoke.spec.ts; tests/e2e/lifecycle.spec.ts (filtered CSV bytes); tests/unit/rules.test.ts (CSV/formula/rows/totals) |
| RPT-002 | PDF p.21 | app/features/Reports.tsx; app/lib/reporting.ts | PASS | tests/e2e/smoke.spec.ts; tests/e2e/lifecycle.spec.ts (filtered CSV bytes); tests/unit/rules.test.ts (CSV/formula/rows/totals); tests/integration/final-review.test.ts FR-06; tests/e2e/final-review.spec.ts FR-06; final-review native/browser regressions: FR-06 |
| RPT-003 | PDF p.21; user reliability objective | app/features/Reports.tsx; app/lib/reporting.ts | PASS | tests/e2e/smoke.spec.ts; tests/e2e/lifecycle.spec.ts (filtered CSV bytes); tests/unit/rules.test.ts (CSV/formula/rows/totals); tests/integration/final-review.test.ts FR-06; tests/e2e/final-review.spec.ts FR-06; final-review native/browser regressions: FR-06 |
| RPT-004 | PDF p.21 | app/features/Reports.tsx; app/lib/reporting.ts | PASS | tests/e2e/smoke.spec.ts; tests/e2e/lifecycle.spec.ts (filtered CSV bytes); tests/unit/rules.test.ts (CSV/formula/rows/totals); tests/integration/final-review.test.ts FR-06; tests/e2e/final-review.spec.ts FR-06; final-review native/browser regressions: FR-06 |
| SET-001 | PDF p.1 lists Settings; detailed UI provisional | app/features/Settings.tsx; app/components/AppProvider.tsx; app/lib/commands.ts (preferences.save) | PASS | tests/e2e/maintenance.spec.ts; tests/e2e/smoke.spec.ts (persisted effects/reset/axe) |
| SET-002 | Existing prototype; user Task 3/6 | app/features/Settings.tsx; app/components/AppProvider.tsx; app/lib/commands.ts (preferences.save) | PASS | tests/e2e/maintenance.spec.ts; tests/e2e/smoke.spec.ts (persisted effects/reset/axe) |
| SET-003 | PDF p.1 role rules; existing Settings UI | app/features/Settings.tsx; app/components/AppProvider.tsx; app/lib/commands.ts (preferences.save) | PASS | tests/e2e/maintenance.spec.ts; tests/e2e/smoke.spec.ts (persisted effects/reset/axe) |
| ROLE-001 | PDF p.23 limited flows; user Phase 9 scope; DSI Interface Content pp.1–7 (expanded explicit role scope) | Students/Requirements/Applications/Attendance/Progress/Evaluations; RoleDashboard; shared services | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts; tests/e2e/interface-dashboard.spec.ts |
| ROLE-002 | PDF pp.19-20; user Phase 9 scope; DSI Interface Content pp.1–7 (expanded explicit role scope) | Students/Requirements/Progress/Evaluations; Faculty/RoleDashboard; shared assignment guards | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts; tests/e2e/interface-dashboard.spec.ts |
| ROLE-003 | PDF pp.7,19-20; user Phase 9 scope; DSI Interface Content pp.1–7 (expanded explicit role scope) | Partners/Opportunities/PostingControls/Placements/RoleDashboard; shared company guards | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts; tests/e2e/interface-dashboard.spec.ts |
| ROLE-004 | Existing evaluation checklist only; absent from primary PDF | app/features/PortalPage.tsx; app/lib/commands.ts (scopedDatabase/role guards); app/components/Workspace.tsx | NOT APPLICABLE | Scope reconciliation; see BUSINESS_RULES and HANDOVER. Not claimed as implemented full expansion/backend. |
| FND-001 | User Tasks 5-6 | app/lib/domain.ts; app/lib/service.ts; app/lib/storage.ts; app/lib/integrity.ts; app/lib/commands.ts; app/components/ui.tsx | PASS | tests/unit/rules.test.ts; tests/components/forms.test.tsx; tests/integration/services.test.ts; tests/e2e/smoke.spec.ts; tests/e2e/restart.spec.ts; test/build/type/lint logs |
| FND-002 | User Task 6 | app/lib/domain.ts; app/lib/service.ts; app/lib/storage.ts; app/lib/integrity.ts; app/lib/commands.ts; app/components/ui.tsx | PASS | tests/unit/rules.test.ts; tests/components/forms.test.tsx; tests/integration/services.test.ts; tests/e2e/smoke.spec.ts; tests/e2e/restart.spec.ts; test/build/type/lint logs |
| FND-003 | User Task 6 | app/lib/domain.ts; app/lib/service.ts; app/lib/storage.ts; app/lib/integrity.ts; app/lib/commands.ts; app/components/ui.tsx | PASS | tests/unit/rules.test.ts; tests/components/forms.test.tsx; tests/integration/services.test.ts; tests/e2e/smoke.spec.ts; tests/e2e/restart.spec.ts; test/build/type/lint logs |
| FND-004 | User Task 6; PDF pp.4,6,11,16,20 | app/lib/domain.ts; app/lib/service.ts; app/lib/storage.ts; app/lib/integrity.ts; app/lib/commands.ts; app/components/ui.tsx | PASS | tests/unit/rules.test.ts; tests/components/forms.test.tsx; tests/integration/services.test.ts; tests/e2e/smoke.spec.ts; tests/e2e/restart.spec.ts; test/build/type/lint logs |
| FND-005 | User Task 6 | app/lib/domain.ts; app/lib/service.ts; app/lib/storage.ts; app/lib/integrity.ts; app/lib/commands.ts; app/components/ui.tsx | PASS | tests/unit/rules.test.ts; tests/components/forms.test.tsx; tests/integration/services.test.ts; tests/e2e/smoke.spec.ts; tests/e2e/restart.spec.ts; test/build/type/lint logs |
| FND-006 | User Tasks 3,6 | app/lib/domain.ts; app/lib/service.ts; app/lib/storage.ts; app/lib/integrity.ts; app/lib/commands.ts; app/components/ui.tsx | PASS | tests/unit/rules.test.ts; tests/components/forms.test.tsx; tests/integration/services.test.ts; tests/e2e/smoke.spec.ts; tests/e2e/restart.spec.ts; test/build/type/lint logs |
| FND-007 | User Task 4/6 | app/lib/domain.ts; app/lib/service.ts; app/lib/storage.ts; app/lib/integrity.ts; app/lib/commands.ts; app/components/ui.tsx | PASS | tests/unit/rules.test.ts; tests/components/forms.test.tsx; tests/integration/services.test.ts; tests/e2e/smoke.spec.ts; tests/e2e/restart.spec.ts; test/build/type/lint logs |
| FND-008 | PDF p.9; user Task 6 | app/lib/domain.ts; app/lib/service.ts; app/lib/storage.ts; app/lib/integrity.ts; app/lib/commands.ts; app/components/ui.tsx | PASS | tests/unit/rules.test.ts; tests/components/forms.test.tsx; tests/integration/services.test.ts; tests/e2e/smoke.spec.ts; tests/e2e/restart.spec.ts; test/build/type/lint logs |
| FND-009 | User objective and Phase 10 | app/lib/domain.ts; app/lib/service.ts; app/lib/storage.ts; app/lib/integrity.ts; app/lib/commands.ts; app/components/ui.tsx | NOT APPLICABLE | Scope reconciliation; see BUSINESS_RULES and HANDOVER. Not claimed as implemented full expansion/backend. |
| AUTH-005 | User complete-front-end instruction §§7–15; related PDF workflow (minimal role UI explicitly demo extension) | app/features/Login.tsx; app/lib/service.ts; app/components/Workspace.tsx | PASS | tests/unit/session.test.ts; tests/integration/services.test.ts (malformed/unavailable/expired sessions); tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-01 |
| REQ-009 | User complete-front-end instruction §§7–15; related PDF workflow (minimal role UI explicitly demo extension) | app/features/Requirements.tsx; app/lib/commands.ts (requirement/submission commands) | PASS | tests/integration/services.test.ts; tests/e2e/maintenance.spec.ts; tests/e2e/lifecycle.spec.ts |
| PLC-009 | User complete-front-end instruction §§7–15; related PDF workflow (minimal role UI explicitly demo extension) | app/features/Placements.tsx; app/lib/commands.ts (placement/certificate commands) | PASS | tests/unit/rules.test.ts; tests/e2e/lifecycle.spec.ts |
| SET-004 | User complete-front-end instruction §§7–15; related PDF workflow (minimal role UI explicitly demo extension) | app/features/Settings.tsx; app/components/AppProvider.tsx; app/lib/commands.ts (preferences.save) | PASS | tests/integration/services.test.ts; tests/e2e/smoke.spec.ts |
| ROLE-005 | User complete-front-end instruction §§7–15; related PDF workflow (minimal role UI explicitly demo extension) | app/features/PortalPage.tsx; app/lib/commands.ts (scopedDatabase/role guards); app/components/Workspace.tsx | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/auth.spec.ts; tests/integration/services.test.ts |
| ROLE-006 | User complete-front-end instruction §§7–15; related PDF workflow (minimal role UI explicitly demo extension) | app/features/PortalPage.tsx; app/lib/commands.ts (scopedDatabase/role guards); app/components/Workspace.tsx | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/auth.spec.ts; tests/integration/services.test.ts |
| ROLE-007 | User complete-front-end instruction §§7–15; related PDF workflow (minimal role UI explicitly demo extension); DSI Interface Content pp.6–7 role separation | app/features/PortalPage.tsx; app/lib/commands.ts (scopedDatabase/role guards); app/components/Workspace.tsx | PASS | tests/e2e/lifecycle.spec.ts; tests/e2e/auth.spec.ts; tests/integration/services.test.ts |
| FND-010 | User complete-front-end instruction §§7–15; related PDF workflow (minimal role UI explicitly demo extension) | app/lib/domain.ts; app/lib/service.ts; app/lib/storage.ts; app/lib/integrity.ts; app/lib/commands.ts; app/components/ui.tsx | PASS | tests/e2e/maintenance.spec.ts; tests/e2e/restart.spec.ts; tests/integration/services.test.ts |
| IU-002 | DSI - Interface Content.pdf physical page(s) 1 | Students; Faculty; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-003 | DSI - Interface Content.pdf physical page(s) 1 | Students; AccountAccess; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-004 | DSI - Interface Content.pdf physical page(s) 1 | AccountAccess; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-005 | DSI - Interface Content.pdf physical page(s) 1 | AccountAccess; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-006 | DSI - Interface Content.pdf physical page(s) 1 | Settings; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts; tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-01 |
| IU-007 | DSI - Interface Content.pdf physical page(s) 1–2 | Opportunities; PostingControls; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-008 | DSI - Interface Content.pdf physical page(s) 2 | Students; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-009 | DSI - Interface Content.pdf physical page(s) 2 | Requirements; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-011 | DSI - Interface Content.pdf physical page(s) 2 | Placements; Progress; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-012 | DSI - Interface Content.pdf physical page(s) 2 | Attendance; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-013 | DSI - Interface Content.pdf physical page(s) 2 | Attendance; Progress; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-015 | DSI - Interface Content.pdf physical page(s) 3 | Dashboard; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts; tests/e2e/interface-dashboard.spec.ts; tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-03 |
| IU-016 | DSI - Interface Content.pdf physical page(s) 3 | Students; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-017 | DSI - Interface Content.pdf physical page(s) 3 | PostingControls; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-018 | DSI - Interface Content.pdf physical page(s) 3 | Partners; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-019 | DSI - Interface Content.pdf physical page(s) 3 | Faculty; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts; tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-01 |
| IU-020 | DSI - Interface Content.pdf physical page(s) 3–4 | Faculty; Students; Placements; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-021 | DSI - Interface Content.pdf physical page(s) 3–4 | Applications; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-023 | DSI - Interface Content.pdf physical page(s) 4 | RoleDashboard; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts; tests/e2e/interface-dashboard.spec.ts |
| IU-024 | DSI - Interface Content.pdf physical page(s) 4 | Students; Requirements; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-025 | DSI - Interface Content.pdf physical page(s) 4–5 | Progress; ProgressReports; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-026 | DSI - Interface Content.pdf physical page(s) 5 | Evaluations; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-027 | DSI - Interface Content.pdf physical page(s) 5 | Partners; Workspace; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-028 | DSI - Interface Content.pdf physical page(s) 5 | RoleDashboard; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts; tests/e2e/interface-dashboard.spec.ts |
| IU-029 | DSI - Interface Content.pdf physical page(s) 5 | Partners; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-030 | DSI - Interface Content.pdf physical page(s) 5 | Opportunities; PostingControls; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-031 | DSI - Interface Content.pdf physical page(s) 5 | PostingControls; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts; tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-04, FR-06 |
| IU-032 | DSI - Interface Content.pdf physical page(s) 6 | Partners; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts; tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-01 |
| IU-033 | DSI - Interface Content.pdf physical page(s) 6 | PostingControls; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-034 | DSI - Interface Content.pdf physical page(s) 6 | Placements; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-035 | DSI - Interface Content.pdf physical page(s) 6 | RoleDashboard; Workspace; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts; tests/e2e/interface-dashboard.spec.ts; tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-02 |
| IU-036 | DSI - Interface Content.pdf physical page(s) 6 | Partners; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-037 | DSI - Interface Content.pdf physical page(s) 6 | Applications; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-038 | DSI - Interface Content.pdf physical page(s) 6–7 | Students; Placements; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts; tests/integration/final-review.test.ts; tests/e2e/final-review.spec.ts (applicable FR cases); final-review native/browser regressions: FR-02 |
| IU-039 | DSI - Interface Content.pdf physical page(s) 7 | Progress; Attendance; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-040 | DSI - Interface Content.pdf physical page(s) 7 | Evaluations; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-update.test.ts; tests/integration/interface-permissions.test.ts; tests/e2e/interface-update.spec.ts |
| IU-041 | DSI - Interface Content.pdf physical page(s) 1–7 | upgrade.ts; storage.ts; integrity.ts; app/lib/domain.ts,commands.ts,updates.ts,rules.ts | PASS | tests/integration/interface-upgrade.test.ts; tests/e2e/interface-update.spec.ts |

## 2026-12-13 Validation planning

FND-009, AUTH-001 through AUTH-004 and STU-005 have proposed checks and boundary cases. Historical verdicts remain unchanged. See the [validation plan](VALIDATION_PLAN.md).

## 2026-12-13 Backend field validation

FND-009 and AUTH-002 have partial coverage in app/server, app/api/validate and tests/unit/preflight.test.ts. No write or hosted authorization certification. See [Supabase mapping](SUPABASE_MAPPING.md).

## 2026-12-13 Shared authentication and coordinator preview

AUTH-001 through AUTH-004 and FND-009 are partial. See app/features/SupabasePortal.tsx, app/api/coordinator/requirements, tests/unit/coordinator.test.ts and tests/e2e/portal.spec.ts. See the [role checklist](ROLE_INTEGRATION.md).

## 2026-12-13 Shared dashboard integration

FND-009 and NAV-001 partial integration now includes the shared WorkspaceFrame, ConnectedWorkspace and CoordinatorReview. See tests/e2e/portal.spec.ts.

## 2026-12-13 Student activation

AUTH-004 partial. StudentActivation in AccountAccess, HostedActivation, api/student-activation and studentActivation.test cover three stages and a closed hosted write path.

## Faculty validation and recovery links

Coordinator faculty directory and validation are covered by tests/unit/facultyDirectory.test.ts, tests/unit/facultyValidation.test.ts, tests/integration/facultyDatabase.test.ts and tests/e2e/portal.spec.ts. The browser tests use simulated responses. Account provisioning remains open.

## Faculty transactions and student preregistration

Faculty profile and section writes are exercised by tests/integration/facultyWrite.test.ts, tests/unit/facultyWriteRoute.test.ts and tests/e2e/portal.spec.ts. Student preregistration reference checks are exercised by tests/unit/studentValidation.test.ts. Hosted account activation and student persistence remain pending.

## Student directory and synthetic activation

Assigned-student access, student number preservation, registration, one-time activation and simulated Auth rollback are covered by tests/unit/studentRoutes.test.ts, tests/unit/studentValidation.test.ts, tests/unit/studentActivation.test.ts, tests/integration/studentRegistration.test.ts and tests/e2e/portal.spec.ts.

## Company management and posting permissions

Company access, MOA dates and approval, supervisor registration, assignment ownership, posting approval order and activation are covered by tests/unit/partnerRoutes.test.ts, tests/integration/companyManagement.test.ts and tests/e2e/portal.spec.ts. The SQL fixture and simulated browser data are local evidence.

## Student number rehearsal on 13 December 2026

Student number preservation and scope are covered by studentRegistration.test.ts, studentValidation.test.ts and scripts/rehearse-functions.mjs. Full hosted staging verification remains open.

## Hosted deployment on 13 December 2026

Hosted database verification covered faculty creation, company creation, registration with a 15-character identifier, section membership, activation and consumed tickets. See TEST_REPORT.md for API permission checks.

## Connected Coordinator verification on 13 December 2026

Coordinator faculty and partner creation verified by browser reload on the shared mock project. Section visibility and connected directory reads are covered in tests/e2e/coordinator-live.spec.ts. See TEST_REPORT.md for test boundaries.

## Faculty and student verification on 13 December 2026

See tests/integration/studentRegistration.test.ts for delayed metadata and ticket consumption, tests/unit/studentRoutes.test.ts for direct-save validation and TEST_REPORT.md for the live cross-role run.

## Student dashboard on 14 December 2026

Student scope, shape, write gating, file validation and stale versions are exercised in tests/unit/studentDashboard.test.ts. tests/e2e/portal.spec.ts covers the Student UI. See TEST_REPORT.md for hosted SQL and browser self-verification.

## Review workflows on 14 December 2026

Submission review, application decisions, scope, stale revisions and rejection reasons are covered by tests/unit/reviews.test.ts and tests/e2e/portal.spec.ts. Hosted SQL and live browser observations are recorded in TEST_REPORT.md.

## Internship placements on 14 December 2026

Placement validation, role restrictions, original revision capture and receipt retries are covered by tests/unit/placements.test.ts and tests/e2e/portal.spec.ts. See TEST_REPORT.md for database and live browser scope.

## Daily attendance on 14 December 2026

Student daily records and assigned Intern Supervisor review map to ConnectedAttendance, attendanceData, `/api/attendance` and `supabase/drafts/attendance.sql`. See `tests/unit/attendance.test.ts`, the student time-out case in `tests/e2e/portal.spec.ts` and `supabase/review/attendance-rollback.sql` for server validation, browser payloads and database checks.

## Weekly progress reports on 14 December 2026

IU-013 and reporting BR-Q12 map to ConnectedWeekly, weeklyData, `/api/weekly`, `supabase/drafts/weekly.sql`, `supabase/review/weekly-rollback.sql`, `tests/unit/weekly.test.ts` and the stale weekly submission test in portal.spec.ts. The connected workflow uses all eligible attendance for the Monday week. The original demo retains its own selection policy.

## Evaluations and internship completion on 14 December 2026

BR-Q13, BR-Q14, BR-Q15 and PLC-009 map to ConnectedCompletion, completionData, `/api/completion` and `supabase/drafts/completion.sql`. Regression evidence is in tests/unit/completion.test.ts, the faculty checklist test in tests/e2e/portal.spec.ts and supabase/review/completion-rollback.sql. Connected roles follow the revised supervisor approval and adviser confirmation order.

## Dashboards and reporting on 14 December 2026

Reports & Analytics maps to ConnectedAnalytics, app/lib/analytics.ts, the shared reportCsv encoder, /api/analytics and supabase/drafts/analytics.sql. Coverage includes tests/unit/analytics.test.ts, the filtered evaluation export in portal.spec.ts and supabase/review/analytics-rollback.sql. The connected report uses calendar dates where the historical demo used academic years.

## Workspace and session verification on 14 December 2026

Account settings, in-app reminders, role-scoped assignments and server session verification map to ConnectedAccount, SupabasePortal, ConnectedWorkspace, accountData, /api/account, server/identity, workspace.sql and session-profile.sql. Coverage includes account.test.ts, identity.test.ts, portal.spec.ts and the transactional workspace-rollback.sql rehearsal. The rehearsal starts from synthetic pending submissions and exercises review, application, placement, daily and weekly reporting, final hours, evaluations, completion, certificate and reports.

## Supabase release candidate on 14 December 2026

Connected account access and display settings map to ConnectedAccount, SupabasePortal and confirmed-email.sql. Coverage includes portal.spec.ts, identity.test.ts and confirmed-email-rollback.sql.

## Shared mock seed on 14 December 2026

The synthetic registration, private document review, application, placement, attendance, weekly report, evaluation and completion scenarios are mapped in SHARED_MOCK_DATA.md. Use supabase/review/seed-checks.sql for read-only checks.

## Revised dashboard content on 14 December 2026

DSI revised pages 1–8 are mapped by role in DASHBOARD_CONTENT_REVIEW.md. The dashboard query and directory use dashboard.sql, dashboard-directory.sql and session-identity.sql. Tests cover analytics, document ownership, identity checks and portal navigation.
