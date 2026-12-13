# Known issues and final operating limits

The Neon Bloom five-role lifecycle exceeded the combined browser run's timeout and passed in isolation on the final build. [Neon Bloom verification](INTRACK_DESIGN.md#neon-bloom)

Both browser lifecycle scenarios passed in Phase 5, including the previously intermittent independent fractional run. Earlier findings remain attributed to their tested builds. Full accessibility conformance and production backend readiness remain open. [Phase 5 verification](INTRACK_DESIGN.md#phase-5-frontend-refinement)

Phase 4 passed the five-role interface-update lifecycle. The distinct independent fractional lifecycle remains outside the current targeted browser run. [Phase 4 evidence](INTRACK_DESIGN.md#phase-4-cross-role-workflows)

Comprehensive five-role lifecycle verification remains deferred after Phase 3. [Phase 3 verification scope](INTRACK_DESIGN.md#phase-3-supporting-modules)

The Phase 2 five-role browser scenario reached completion before a placement status label assertion failed. The label was restored and verified by a focused browser test. See [Phase 2 verification](INTRACK_DESIGN.md#phase-2-workflow-screens) for the scope of the final checks.

The intermittent independent browser lifecycle test remains open from the [Phase 1 foundation run](INTRACK_PHASE1_FOUNDATION.md). The continuation used targeted browser coverage.

See the [INtrack Phase 1 milestone record](INTRACK_PHASE1_FOUNDATION.md) for current visual verification and pending review.

Final tested candidate 59a5a5f on frontend/interface-update. All 6 new medium findings Fixed with targeted and final 130 native/49 browser/production evidence; no known unresolved reproduced defect prevents a mandatory workflow. Original 16 remain VERIFIED FIXED at their tested boundaries. This does not establish exhaustive defect absence. FINAL_RELEASE_REVIEW discloses that the same session authored implementation/repairs: fresh-context/personnel independence UNVERIFIED.

| Item | Classification | Limit / receiving-team action |
| --- | --- | --- |
| Approved ERD/API/rubric/assignment/provisioning policy | BLOCKED externally / exact compatibility UNVERIFIED | AUTH-004 requires institutional agreement; local invitation/activation is functional. Resolve D-043–052 before real integration. |
| Actual backend/database/production security | NOT APPLICABLE to front-end delivery | No server/database/production auth/email/private file infrastructure; implement and validate externally. |
| Local invitation/reset mechanism | Accepted demonstration limitation | Links/codes work only in the same origin/profile, not email. Inspectable local UUID requests/verifiers cannot prove ownership. No production token-security claim. |
| Password verifier | Accepted demonstration limitation | No plaintext new password persisted; existing lightweight verifier is not a production adaptive password hash. Public seeded/new staff credentials are synthetic. |
| Legacy supervisor migration | Accepted explicit compatibility policy | Old operational accounts become Intern; no privilege escalation. Upgraded data has no auto-inserted admin; coordinator creates one deliberately without resetting. Reviewed hours retain original attribution/provenance. |
| Coordinator application authority | Specification conflict / reversible policy | Retained oversight uses same terminal decision; updated PDF does not clearly revoke it. Backend/institution must confirm authority. |
| Current adviser/Intern reassignment | Accepted demo policy | One current adviser; ongoing adviser conflict blocked. Pending company evaluation transfers in-place; submitted company evaluation freezes ongoing supervisor transfer. Historical records retained. |
| Attendance/report correction | Accepted bounded workflow | Reject/resubmit reports retains history; no silent attendance edits/deletion. Official attendance details, correction authority and frequency remain unapproved. |
| Origin/profile/device locality | Accepted limitation | Browser-local persistence, no shared server/cloud backup. Clearing/eviction can lose data. Supported same-origin tab/restart persistence is tested, cross-device is not claimed. |
| Whole-snapshot stale conflicts | Accepted limitation | Unrelated changes can require warned reload/re-entry. No automatic stale field merge. |
| Legacy/bounded receipts and activities | Accepted compatibility/retention rule | Old receipts without fingerprints readable but cannot safely replay; latest 200 receipts/300 normal activity events are not permanent production audit. Embedded attempts/decisions preserved. |
| Reset cross-store failure | Accepted limitation | Session clears first; failed later replacement may sign out with records intact. Never auto-reseed valid data. |
| Hours/grades/calendar | Accepted reversible demo precision | Shared compensated 12-significant-digit hours; approved hours for completion; grade 0–100 without pass/weight policy; UTC date boundaries. Agree institutional rules. |
| Files/viewers/scanning | Bounded tested behavior | Real TXT/PDF/PNG/JPEG Blobs/bytes, metadata and download; MIME/content guards are not malware scanning. Native PDF viewer varies; download available. |
| Volume/quota/endurance | UNVERIFIED beyond bounded regressions | Native failed-write/corrupt/upgrade rollback and 1000-extra-student fixture exercised; no real OS quota exhaustion or endurance guarantee. |
| Browsers/accessibility/printing | UNVERIFIED beyond configured checks | Chromium desktop/mobile, selected axe/keyboard/print-media only. No Firefox/WebKit/manual screen-reader/full WCAG/physical paper certification. |
| Dependencies | LOW accepted maintenance limit | ESLint 9.39.5 inherited deprecation; optional @emnapi/runtime1.11.3/@img/sharp-wasm32@0.35.5 marked extraneous by npm ls, which exits0. No new dependency/security certification. |
| Optional excluded functions | NOT APPLICABLE | Student self-evaluation, separate directory export, optional deadline/program restrictions and actual server integration remain excluded; updated role portals and modality filters are now specified, not excluded. |

Use only synthetic data on localhost/HTTPS. API mode fails explicitly, with no fallback. Current source has no known unresolved reproduced mandatory front-end defect after repairs; final full regression49/49 and build passed. This statement does not assert defect absence or independent certification.

Final review clarifies Active state versus available eligibility, restored rendered/approved sorts, current placement-year My Interns filtering, admin credential revocation and derived report status/CSV. Backend exact compatibility and institutional provisioning approval remain external; these are not hidden front-end implementation blockers. The final review was completed, superseding earlier postponement, with the independence limitation above.

## 2026-12-13 Supabase identity check

Portal session and domain integration remain pending. Student and company staff detail rows were outside the identity check. Student numbers such as 2023-01957-MN-0 require 15 characters. The unapplied supabase/drafts/student-number.sql needs dependency and constraint review in staging. Existing access tokens can remain valid until expiry. RLS and table permissions have not been fully audited.

## 2026-12-13 Validation planning

Student number length, allocation semantics, phase gates and policy coverage need reconciliation before schema changes. See the [validation plan](VALIDATION_PLAN.md).

## 2026-12-13 Backend field validation

Student identifiers, PUP marks, attendance, separate remarks, approval history and academic years need storage review. Assignment and transaction checks remain pending. Company joins have offline tests only. See [Supabase mapping](SUPABASE_MAPPING.md).

## 2026-12-13 Shared authentication and coordinator preview

Recovery and invitation templates, successful delivery, forced password changes, activation and administrative revocation require further work. Database permissions and authenticated reads remain unverified on hosted data for this change. See the [role checklist](ROLE_INTEGRATION.md).

## 2026-12-13 Shared dashboard integration

The Supabase overview shows only requirement totals. No hosted data regression was performed. Writes, submissions and dashboards for other roles remain pending.

## 2026-12-13 Student activation

Hosted account.activate returns 503 until atomic password and profile changes, temporary credential expiry, revocation, and idempotency are available. Pending profile verification has not been exercised on hosted accounts.

## Live authentication follow-up

Intermittent network failures required retries. The latest login reference specifies a reset link. Hosted recovery still uses email codes. A positive student activation test requires a pre-registered pending student, temporary credential expiry and the pending activation transaction.
