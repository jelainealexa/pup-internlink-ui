# Decision log

Current revised Google Doc scope and verification are recorded in [Revised interface content review](REVISED_INTERFACE_CONTENT.md). The evidence below refers to the earlier release.

## Autonomous front-end implementation decisions — 2026-11-19

The user's complete front-end instruction supersedes Phase 0-only execution limits and excludes actual backend development/integration. The following reversible demonstration policies are implemented in `app/lib/rules.ts` and `commands.ts`; none is asserted to be an approved institutional rule.

- D-016: Preserve Next/React/TypeScript/CSS and existing URL paths. Thin explicit route files compose module components; replace disconnected fixture pages/local-only mutation components because they cannot satisfy shared persistence. Preserve historical CSS backups unimported.
- D-017: IndexedDB stores one versioned normalized snapshot including actual attachment Blobs, with readwrite transactions, revision conflicts and bounded idempotency receipts. No automatic reseeding when data exists or is damaged. Reset requires the exact phrase RESET DEMO; valid data reset is coordinator-only. Corrupt-schema recovery is explicitly destructive and available from the error state.
- D-018: Synthetic authentication uses a public demonstration password verifier in seed/account records, never plaintext stored passwords. A non-secret account ID/expiry marker in localStorage persists an eight-hour simulated session. New student/supervisor profiles get linked synthetic accounts. Real server security remains out of scope.
- D-019: Demo acceptance and placement require all current mandatory documents Approved, deliberately stricter than the PDF's ambiguous Submitted wording. Rejected requirements can be resubmitted as new immutable attempts; only the latest Pending attempt can be reviewed. Requirement classification changes affect future placement obligations; each placement freezes its required definition IDs at creation.
- D-020: New opportunities require coordinator approval. Approved, current MOAs are eligible; expiration within 30 inclusive calendar days is Expiring Soon. Pending/future/expired MOAs block new applications/placements. Existing records remain visible.
- D-021: Capacity is consumed only by placement creation, not acceptance; Completed placements retain their slot, Terminated placements release it. Unique application/placement and one ongoing placement per student are transactional guards. One application per student/opportunity is retained permanently; rejection is not erased by reapplying.
- D-022: Dates use ISO calendar dates; equal start/end is permitted. Required hours are positive finite numbers; reports are one per placement/work-date, positive up to 12 hours, within placement dates and not future. Submitted and Reviewed totals stay separate; only Reviewed hours count officially. Ongoing placements with no work-date report for over seven days are flagged. Near-completion means at least 75% Reviewed hours.
- D-023: Each new placement creates exactly two obligations for its assigned faculty/supervisor. Only that active evaluator can submit once. Demo grade range is 0–100 with comments; no institutional pass threshold is invented. Coordinator completion requires reviewed hours, no pending reports, frozen mandatory approvals and both evaluations. Synthetic certificate metadata is separately recorded after completion, never automatically generated or represented as official issuance.
- D-024: Coordinator has maintenance/decision rights; students submit their own records; faculty review assigned students; supervisors review/evaluate assigned placements and see their own company. Complementary interfaces are explicitly labelled demonstration extensions. Read projections remove unrelated student records and credential verifiers; these are client simulation boundaries, not production confidentiality guarantees.
- D-025: Seven report categories derive from saved records; CSV uses the exact generated snapshot, quotes fields and prefixes formula-like strings. Settings persist per account and affect default year/landing, table density, dashboard reminder counts, text size and motion. No email/SMS notifications are claimed.
- D-026: Test stack uses Vitest/Testing Library/fake-indexeddb and Playwright/axe. The first install detected a genuine peer mismatch with Node 20 type definitions; @types/node was aligned to running Node 24 without force/legacy-peer-deps. Framework/runtime versions remain unchanged. Isolated Next build directories preserve pre-existing dev processes.

Additional implementation review decisions:

- D-027: Use installed Next documentation's native history integration for URL-only filters. Read current location inside the handler so rapid reset/sort/search changes cannot reuse stale router parameters. The originally intermittent browser regression now passes.
- D-028: Preserve existing workspace installations/processes; verify the lockfile separately in a fresh git-archive of implementation checkpoint 10d77a3. Local commits use the same explicit Codex identity as the Phase 0 audit through command-local git configuration; no user/global identity configuration is changed.
- D-029: Attention cards explicitly constrain their destination to latest document attempts/current academic year and ongoing evaluation/report obligations. Historical attempts remain available through an explicit filter. Near-completion quick links select only ongoing placements with at least 75% reviewed hours; progress summary metrics use the selected academic year. Dedicated browser regressions compare each dashboard count to its destination.
- D-030: Demo date-only comparisons use UTC ISO days; audit timestamps are ISO UTC and display in browser locale. Engineering input bounds are 10,000 capacity/required hours and 12 daily report hours. These are reversible synthetic safeguards, not an approved institutional calendar or maxima. Post-filter checkpoint 5bec604 was independently archived and clean-installed after the initial 10d77a3 verification.

- D-031: Recovery reset distinguishes unreadable record storage from unreadable session storage. Only an actual record-store failure can enter explicit damaged-data recovery; a session-storage exception preserves valid records and propagates the error. A dedicated service regression verifies the existing records remain identical.
- D-032: Search text remains in the input while URL transitions catch up; current-location guarded synchronization handles reset, linked query changes and browser history. A controlled URL-only value lost fast keystrokes despite paste/fill tests passing. Actual zero-delay ID/name keystrokes and immediate reset assertions now run in the browser regression suite.

## Historical Phase 0 decisions

Date 2026-11-19. Statuses distinguish adopted audit handling from implementation proposals requiring later work. No proposed architecture was implemented in Phase 0.

| ID | Status | Decision / rationale | Consequences / revisit gate |
| --- | --- | --- | --- |
| D-001 | Adopted for Phase 0 | Documentation and audit evidence only; retain framework/UI and existing source. | No feature fixes, dependency upgrades, production integrations, push or merge into main. |
| D-002 | Adopted for Phase 0 | Create audit/phase-0-baseline from initial main; fetch and fast-forward only audit branch after discovering four newer commits. | Final application baseline aae8d87, local main stays 2d84677. Preserve older evidence as superseded. No existing tracked changes were overwritten. |
| D-003 | Proposed | Opaque internal IDs and normalized front-end relationships, DTO mapping rather than names as joins. | Final production mapping blocked on approved ERD; candidate entities are not approved tables. BR-Q01. |
| D-004 | Proposed | Small versioned IndexedDB demo snapshot/file adapter, explicit seed/reset/errors and transaction revision. | Validate complexity against academic needs in Phase 1; localStorage only for small preferences if needed. Test rollback/reload/quota/migration and isolation. |
| D-005 | Proposed | One typed async service seam; explicit demo/API composition with no fixture fallback. | Synthetic local behavior cannot impersonate real integration. API auth/DTO/transactions external. FND-003/009. |
| D-006 | Proposed | Keep App Router and current /dashboard/internships URLs; central route/query parser and service-owned business rules. | Resolve mount-only URL copying and contextual links using installed framework docs; avoid URL renames/redesign. |
| D-007 | Unresolved | Account/profile provisioning, role/assignment permissions and production session mechanism. | Approved lifecycle/matrix/API required. Demo identity is only a labelled simulation. BR-Q02/03. |
| D-008 | Unresolved | Mandatory submitted versus approved, opportunity approval, MOA eligibility, capacity consumption and multiple placements. | Owner/instructor/ERD agreement before encoding authoritative policies. BR-Q04/06/07/08/10. |
| D-009 | Unresolved | Hours/report schedule, grade rubric, completion, certificates, termination/cancellation. | Preserve explicit uncertainty; no invented passing grades, certificate issuance or 75% policy. BR-Q11..16. |
| D-010 | Proposed | Reuse current forms/filter/sort/review content, shared accessible fields/dialog/states; repair functional mobile defects without aesthetic redesign. | Unit/component/adapter/E2E tests cover meaningful workflows. |
| D-011 | Adopted for Phase 0 | Existing workspace server preserved; isolated git-archive copy used for clean lockfile/build/runtime checks after Windows EPERM. | Exact commands/warnings/paths retained. Scripts disabled on install; successful build does not erase failed lint. |
| D-012 | Adopted for Phase 0 | Native CUA unavailable; temporary external Playwright plus existing Chromium used for actual browser observation. | No application test dependency installed. Observation harness stored as .cjs.txt evidence so root lint does not treat it as product code. Native/cross-browser/accessibility limitations disclosed. |
| D-013 | Proposed / scope gate | Full student/adviser/supervisor portals, self-evaluation, detailed settings and optional student export require scope confirmation. | Related submissions/assigned evaluations specified by PDF are tracked separately; no unrelated portal features inferred. |
| D-014 | Adopted for Phase 0 | Preserve user PDF untracked; retain extraction/hash and provenance in docs rather than silently staging it. | PDF is required locally for visual rereview; approved document owner may later choose to version it. |
| D-015 | Adopted for Phase 0 | Assess audit completion separately from application readiness. | Phase 0 PASS with documented missing external specifications; application FAIL; backend integration blocked pending actual contract/environment. |

No decision above is recorded as owner-approved database design unless a later evidence link and approval date are added. Update this log when policies change and identify affected requirements/tests explicitly.

## Verification repair decisions (2026-11-19)

These are reversible demonstration engineering policies, not additional institution-approved rules.

- D-033: Existing IndexedDB snapshots are validated in a readonly transaction. Only absent snapshots initialize under a write transaction. A failed open can be retried; corruption is surfaced without automatic replacement.
- D-034: All domain SaveForms capture the revision of the data used to populate their inputs. Background refresh cannot authorize overwriting a newer snapshot. After one successful own command the form revision advances once. A conflict preserves input and offers an explicit reload that warns of input loss. Unrelated changes may require reloading too; field-level merges are deliberately not guessed.
- D-035: Idempotency receipts include a canonical SHA-256 command fingerprint (including actual file bytes). Same actor/key/intent replays the original result; changed intent conflicts. Legacy version-1 receipts without fingerprints stay readable but cannot safely be replayed; a new key and review of existing records are required. No saved snapshot is reset for this optional receipt field.
- D-036: Positive finite fractional hours are accepted consistently by forms and services. Shared compensated sums normalize to twelve significant digits for practical demonstration arithmetic. Percentages use that precision rather than rounding an incomplete value up to 100 at one decimal place. Report-level, student-level and dashboard totals use the same sum. This is browser numeric arithmetic, not an approved timekeeping precision/rubric.
- D-037: Academic years must be consecutive YYYY-YYYY values in all relevant writes; basic phone validation requires at least five digits and allowed contact punctuation. These bounds are format guards, not proof of a working telephone or approved program catalog. Student edit options preserve existing string-contract program/year values.
- D-038: Without a saved preference, the default year follows the scoped student, assigned placement or company, then UTC current year. Availability projections use the service clock. Student read projections include eligible opportunities and own application history, not other draft postings from the same company.
- D-039: Confirmed-action errors render inside the active dialog. Empty creation prerequisites show explicit actionable states. Unknown runtime commands fail validation without mutation.
- D-040: Reset checks/clears the separate session store before destructive database replacement. If clearing fails, records remain intact. If replacement then fails, the user may be signed out while records remain; the two browser stores are not a production cross-store transaction.
- D-041: The audit preserves d71e726 initial findings and failing evidence before repairs. Newly written test-selector/fixture mistakes are retained as harness failures, not counted as product defects. The same agent has implementation history and authored the repairs, so this pass cannot claim fresh-context/personnel independence.

- D-042: A two-worker exploratory browser run passed 39/40 but a hidden-tab save timed out waiting for navigation. The trace shows a successful save and completed HTTP200 RSC responses while the edit view remained in the background. Multi-tab tests now deliberately foreground the tab before interaction, matching ordinary user interaction, retaining all persisted-value/conflict assertions. Preserve the failed parallel run and repeat the targeted scenario plus the configured single-worker full suite; do not raise timeouts or suppress the failure.

## Incremental interface decisions (2026-11-20)

Source: complete DSI - Interface Content.pdf,7pages; delta IU-001–042. These choices implement the updated interfaces without claiming approved institutional business policy. Earlier conflicting demo decisions are superseded by the following entries; original audit/verification decisions remain historical.

| ID | Decision and scope | Rationale / evidence |
| --- | --- | --- |
| D-043 | Keep Coordinator internal key/display OJT Coordinator. Legacy Company Supervisor→Intern Supervisor; explicitly provision new company admins only. | Preserve saved profile/evaluator/placement IDs without privilege escalation; upgrade/native tests and five-role browser journey. |
| D-044 | Pending Activation separate from Deactivated. Faculty pre-registers into own assignment; coordinator manages reassignment. | Updated p.1/3. Institutional adviser provisioning cardinality not approved; current demo one adviser, no conflicting ongoing transfer. |
| D-045 | Local invitation24h/reset15min, account/email/purpose-bound single-use; password8–128 letter+digit. Credential-version revocation and hashed verifier. | Functional browser-local simulation only, no actual emails or security certification. Content-bound public retries do not consume a token twice; a distinct reused request fails. |
| D-046 | Two-stage posting decisions, then explicit activation; derived Filled; material save restarts approvals, unchanged save retains them. Legacy Approved→Active with legacy provenance. | Updated p.3/5–6; no fabricated historical company approval. Approved availability still depends on eligible MOA/capacity/active assignment. |
| D-047 | Intern decides assigned opportunity applications. Coordinator retains oversight via same one-way decision record. | Updated p.3 says monitor, p.6 grants Intern decisions; revocation/override authority unresolved. Terminal transition prevents contradictory role outcomes. No automatic placement on acceptance. |
| D-048 | Before mandatory latest approval gates acceptance/placement. Freeze all currently mandatory phase IDs at placement creation for completion. | Original submitted-vs-approved remains stricter demo choice; During/After must not prevent initial placement. Later master additions not retroactive. |
| D-049 | Daily attendance positive≤12h/date; weekly1–7days references attendance; approved report contributes once. Legacy daily alternative cannot overlap. Rejected attempts retained and resubmitted; faculty remarks separate. | Updated p.2/4–7 does not define official attendance schedule/precision/correction; chosen reversible demonstration behavior. Legacy Reviewed hours grandfathered without changing totals. |
| D-050 | Company admin manages own Intern accounts/opportunity assignments/placement assignments. Block Intern deactivation with ongoing placements; transfer pending company obligation in-place, audit assignment; submitted company evaluation freezes ongoing transfer. | Preserve two obligations and historical evaluations. Ongoing faculty reassignment is blocked; closed history stays readable without new document-review authority. |
| D-051 | Version-two snapshot upgrade validates source then commits atomically; no automatic reset/admin insertion. Unknown/damaged versions remain error states. | Upgrade test retains IDs/credentials/files/evaluations/hours; injected failed write leaves raw original snapshot unchanged. Fresh seed includes separate admins only. |
| D-052 | Prior certification is superseded for the interface candidate. Original94 requirement IDs preserved;37 changed/new requirements appended;5 IU analysis rows reuse existing IDs. | Internal verification only; final targeted independent review intentionally postponed. Preserve original16 findings and historical test evidence. AUTH-004 institutional provisioning agreement remains externally blocked despite working local account workflow. |

## Final review repairs (2026-11-20)

- D-053: Apply existing session/request revocation consistently to administrative email/activation changes. FR-01 reproduced dormant faculty-session revival and still-usable reset requests; new native session/transaction tests verify revocation without changing ordinary profile edits.
- D-054: Preserve the original Available opportunities metric separately from the updated Active-state metric. Use the shared derived Filled state in reports/filtering/CSV, expose both approval stages/Deactivated, preserve grouped Pending Approval and legacy Closed aliases. FR-03/06 demonstrate why state and eligibility cannot be conflated. Explicit activation enforces the already documented MOA rule (FR-04); natural expiry does not delete or silently rewrite historical postings.
- D-055: Restore original rendered-hours directory display/sorting alongside approved hours; My Interns uses placement year rather than registration cohort. FR-02/05 are demonstrated with ordinary UI operations, not data-storage edits. No change to official approved-hour completion policy.
- D-056: Final review is authorized and supersedes earlier postponement, but this root session retains implementation history and authored the repairs. Record original3698d8d, first repair54e9a11 and final application/test candidate59a5a5f separately from the documentation commit. Functional handover verdict must be bounded; personnel/fresh-context independence and exact backend compatibility cannot be claimed.

## 2026-12-13 Supabase identity check

The local /auth-check verifies a Supabase token and resolves users.auth_user_id server-side. Faculty reads returned 42501 with the publishable client. Only the verified caller's role is returned. Map faculty through faculties.is_coordinator, company to Company Supervisor and supervisor to Intern Supervisor. The check signs out immediately and grants no portal session.

## 2026-12-13 Validation planning

Defer additional hosted data loading until the final mock testing phase. Review field definitions before migrations. See the [validation plan](VALIDATION_PLAN.md).

## 2026-12-13 Backend field validation

Owner confirmed unified login and same-company Company Supervisor application decisions. Faculty Adviser completion follows the updated frontend. Asia/Manila is the proposed calendar boundary. See [Supabase mapping](SUPABASE_MAPPING.md).

## 2026-12-13 Shared authentication and coordinator preview

Keep the demo default. NEXT_PUBLIC_DATA_MODE=supabase-auth selects the isolated unified login and limited role preview. Use per-tab SDK storage for this prototype. No hosted data loading. See the [role checklist](ROLE_INTEGRATION.md).

## 2026-12-13 Shared dashboard integration

Preserve coordinator navigation and reuse the existing requirement inputs. Unconnected destinations show explicit availability messages. Do not fabricate totals or load demonstration data.

## 2026-12-13 Student activation

The student activation form uses a per-student temporary default password and optional first and last name corrections. Preserve the full student identifier as text.
