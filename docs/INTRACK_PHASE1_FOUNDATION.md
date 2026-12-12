# INtrack Phase 1A and 1B

The working branch is `frontend/intrack-phase1`, created from the checked-out `main` at `b2b3264` to carry forward the author's local Phase 1 changes. The historical `frontend/final-release` branch is at `2a16fdf`. This milestone covers the visual audit and foundation.

## Audit and implementation

| Area | Audit finding | Phase 1B implementation |
| --- | --- | --- |
| Color and typography | Global tokens still declared institutional colors and the older fonts. The draft stylesheet replaced them with a second set of definitions. | `tokens.css` owns the Rose & Petrol palette, semantic colors, Sora display typography, and Geist interface typography. Fontsource imports and the browser-local description in `app/layout.tsx` were verified. |
| Navigation | Dark-rail foregrounds, gold selection details, and the old IL monogram remained in the shell beneath the draft overrides. | `shell.css` owns the light rail, visible selection, petrol focus ring, and 44 px mobile links. `Workspace.tsx` uses the IN monogram on desktop and mobile. |
| Actions and statuses | Destructive hover used a hardcoded red. Urgent metrics depended on a separate draft override. | `components.css` owns the prescribed solid destructive states and rectangular semantic labels. `pages.css` keeps urgency styling tied to the existing metric classification. Existing icons, action labels, and confirmation logic are reused. |
| Sign-in and data surfaces | The draft applied translucency to the workspace header and defined unused glass and grain helpers. | `intrack-phase1.css` limits the effects to sign-in and supports reduced transparency and forced colors. Tables and routine forms stay opaque. |
| Interaction contrast | The primary rose on soft rose measured 4.11:1. | Text on soft rose uses the darker pressed rose where that pairing occurred. Row-level hover follows rows with a navigation destination. |

The browser-local disclosures, five role definitions, authenticated command paths, record data, and directory routes carry forward from the checked-out application. The next review covers shared component behavior, filter affordances, and dashboard structure. No new requirement IDs, institutional rules, or workflow states are introduced by this styling milestone.

## Verification

Phase 1 evidence is self-verified and separate from the historical release review.

- Baseline route generation, TypeScript, lint, and production build completed. The initial baseline Vitest run passed 117 cases, with four worker startup timeouts. npm launch was blocked by NVM, so validation used the installed CLI entrypoints.
- Phase 1B passed route generation, TypeScript, lint, and the isolated production build. The Vitest retry with one worker passed all 132 cases in 11 files, including the independent-audit and final-review regression files.
- The viewport sweep checked sign-in, the coordinator dashboard, the student dashboard, and the student directory at 1440, 1280, 1024, 768, 390, and 320 px. Both fonts loaded and the document fit at all 24 viewports. Screenshots exposed a sign-in footer alignment issue and a wrapped narrow-header action. After adjusting both styles, the final production build passed sign-in footer containment at all six widths and the coordinator header check at 320 px.
- Targeted axe scans on the final production build returned zero violations for sign-in at 320 and 1440 px and the coordinator dashboard at 320 px. These scans cover the rendered states inspected.
- Baseline Playwright refinement checks passed two cases and timed out on the combined five-portal check. The full Phase 1B run, built before the final sign-in footer and 320 px header adjustments, passed 49 of 52 cases, including all three mobile cases and the five-portal accessibility, keyboard navigation, and responsive table check.
- The three full-run failures were timeouts in the placement guard, partner directory matrix, and independent fractional lifecycle. The placement guard and partner directory passed separate retries on the final build. The fractional lifecycle timed out at Log out in the full run, at requirement classification in the first retry, and at the placement confirmation checkbox in an isolated retry. The full run remains below the passing gate.
- On the final build, both password-control scenarios also passed. The combined five-portal check timed out in its final targeted run, and the role-by-role retry timed out waiting for the sign-in field. The earlier five-portal pass and the three final targeted axe scans apply to their respective builds. Full WCAG 2.2 AA conformance remains unverified.
