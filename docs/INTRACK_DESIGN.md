# INtrack design reference

## Authentication refinement

Sign-in, account activation, and password recovery share the Neon Bloom authentication shell. Authentication forms use task-specific feedback without the general record-save confirmation. The sign-in account picker reads the existing seed and is available in browser-local development or an opt-in demo build with `NEXT_PUBLIC_ENABLE_DEVELOPER_TOOLS=true`. API mode excludes the picker and the seed password.

Self-verification passed lint, TypeScript, both production builds, 134 native tests and five browser regressions on the final demo build. Browser checks covered clipboard and form fill, the pending button and card dimensions, focused failure feedback, role restrictions, activation and password recovery. A separate API-mode browser check confirmed both account lists were absent, and the seed password was absent from its client assets. All four authentication screens were reviewed at 390, 768 and 1440 px.

## Component correction

Regular portals use task and account terminology. To access seed accounts or recover stored fixtures, enable `NEXT_PUBLIC_ENABLE_DEVELOPER_TOOLS=true` before building and open `/developer` in demonstration mode. Reset still requires the confirmation phrase and retains the service's coordinator and damaged-storage safeguards.

Metric ledgers use transparent rounded rows with a bounded hover fill. Account access forms use one outer glass surface, with separate input styling for Chromium autofill. The student journey shows approved hours, completion percentage, remaining hours and the placement end date beneath the timeline. The manually adjusted grain settings are preserved.

Self-verification passed lint, TypeScript, the production build, all 132 native cases across the initial run and focused retries, and eight targeted browser cases. Chromium rendering checks covered all five portals at 1440, 768 and 390 px, including keyboard focus, hover, active sign-in and forced autofill.

## Hot-pink, blue and frost refinement

The current palette and surface controls are in `app/styles/tokens.css`. The workspace atmosphere is a viewport-fixed decorative layer in `app/styles/intrack-phase1.css`. The workspace header derives its demonstration indicator from the configured service mode.

The initial verification passed lint, TypeScript, the production build, and 130 native tests. An isolated password component rerun passed the two cases whose worker timed out. Browser verification passed the progress filter matrix, five-portal accessibility and navigation checks, and the student workspace. The directory test dropped one keystroke in the combined run and passed in isolation.

The final production build passed the fixed-background regression at 390, 768, and 1440 px and the student workspace test. Visual checks covered sign-in, the coordinator overview, Faculty Management, the student profile, and Progress Monitoring before and after scrolling.

## Atmospheric refinement

The refined Neon Bloom palette and effects live in `app/styles/tokens.css`. The ambient and feature meshes provide light for the frosted and smoked surfaces. Adjust the brand ramps, light colors, `--grain-opacity`, `--glass-opacity`, `--smoke-opacity`, and `--glass-blur` there. The previous Neon Bloom implementation is preserved in local checkpoint `b394617`.

Self-verification passed lint, TypeScript, the production build and 132 native tests. Targeted Chromium checks covered coordinator metric destinations and reminders, independent student directory filtering and both hour sorts, settings, account access, the student workspace, and desktop and mobile report exports and print. Rendered sign-in, overview, directory and settings were reviewed at desktop or mobile widths from 390 to 1440 px.

The five-portal axe, responsive navigation and keyboard test timed out in the combined run and passed in isolation on the final build.

## Neon Bloom

The current visual direction uses a near-black canvas, plum surfaces, luminous pink, violet atmosphere, and teal progress. Edit the primary and accent ramps, `--plum`, `--violet`, and `--feature-mesh` in `app/styles/tokens.css`. Semantic colors remain separate. Glass, grain, and the luminous curve are reserved for signature surfaces. The student workspace separates next actions from other people's reviews, the profile groups records into four sections, and student report lists summarize the work with full remarks available inside each record.

Self-verification passed lint, TypeScript, production build, and all 132 native tests. Browser coverage included five-portal axe and keyboard checks, the student workspace regression, the independent fractional lifecycle, and desktop and mobile reporting with CSV and print. Visual review covered the student dashboard, profile, requirements, and reports at representative widths between 390 and 1440 px. The five-role lifecycle exceeded the combined run's timeout and passed in isolation on the final build in 3.6 minutes.

## Customize the theme

Edit `app/styles/tokens.css` to change the brand. The `--rose-*` ramp sets the hot-pink primary colors and the `--blue-*` ramp sets the secondary colors. The glass gradients use these ramps. The progress fill and glass reflections use frost-white tokens. Check the action foregrounds against the new fills and verify focus and text contrast.

The **Feature surfaces** group controls the mesh, grain, glass, and overlays. The **Typography**, **Layout**, and **Data visualization** groups control the remaining appearance. Success, warning, review, error, and destructive actions have their own semantic tokens.

- Use hot pink for primary actions, blue for secondary calls to action and focus, and solid red for destructive confirmation. Use Sora for headings and important numbers and Geist for controls and records.
- Use smoked surfaces for tables, filters, and forms, frosted surfaces for selected summaries, and the signature mesh for sign-in, the student journey, and coordinator placement coverage. The shared styles provide opaque fallbacks.
- Use shared status labels with icons and semantic tones. Keep the original workflow label visible. Use a record link for actions on a table row and preserve the table's numeric alignment.
- Keep the directory search, program, activation, status, and sort controls available. Put occasional filters behind the native disclosure and retain removable URL-backed filters. Desktop headers and the responsive sort field write the same sort parameter.
- Lead dashboards with the role's responsibilities and link counts to the filtered records. The student journey presents Preparation, Application, Placement, Internship, and Completion from scoped records. It uses the shared approved-hour selector and the recorded placement status. These stages are display labels.

## Verification

### Phase 5 frontend refinement

The final preview passed lint, TypeScript, the production build, 132 native tests, and 10 targeted browser tests. Both the complete five-role lifecycle and independent fractional lifecycle passed. Targeted axe checks and keyboard navigation passed across the five portals. The coordinator overview, student directory, and journey were visually reviewed at 1440, 768, and 390 px without page overflow.

These are self-verified results for the browser-local frontend. Full WCAG conformance, production authentication, backend enforcement, and a production data adapter remain outside this handover.

### Phase 4 cross-role workflows

Dashboards link to assigned review records and placements ready for confirmation. Pending applications, documents, and reports identify the responsible role and link to decision forms for eligible reviewers. Student next actions retain the placement context for attendance, weekly reporting, evaluations, and completion. Application and report forms return to their originating record when that context exists. Completion checks reuse the existing selector and display full readiness only where the role can review the relevant records.

Phase 4 self-verification passed lint, TypeScript, production build, all 132 native cases, and eight targeted browser cases. The existing five-role lifecycle passed in full on the same build after updating the test to open the opportunity filter disclosure before selecting its options. Student, faculty, and supervisor screens were reviewed at 390, 768, and 1440 px without page overflow. Full accessibility conformance remains outside this verification.

### Phase 3 supporting modules

Partner profiles summarize agreement status, eligible capacity, and ongoing placements. Opportunity details distinguish filled capacity from slots currently open to applicants. Faculty search and responsibility links use existing personnel and assignment records. Reports chart the generated status counts alongside the exact export rows. Settings group personal preferences and isolate the confirmed demonstration reset. Account access screens share the sign-in treatment and retain the local-link disclosures.

Phase 3 self-verification passed lint, TypeScript, production build, and all 132 native cases. The first targeted browser run passed 11 of 12 cases. Its edit test matched two placement summaries. Scoping the selector preserved the assertion and the test passed on the final build. Four final browser checks also passed for partner and faculty navigation, report counts, status filters, CSV, and desktop and mobile print. Desktop and mobile review covered reports, partner details, settings, and password recovery. Comprehensive lifecycle verification remains deferred.

### Phase 2 workflow screens

Student, application, placement, progress, requirement, attendance, and evaluation screens use their existing scoped records and workflow commands. The student profile and placement record link to attendance for the displayed placement. Progress shows rendered and approved hours separately, and its reporting-exception view uses the existing reporting-gap rule. Requirements distinguish missing submissions from pending verification and rejected attempts. Assessment screens retain the existing demonstration score scale.

Phase 2 self-verification passed lint, TypeScript, and the production build. All 132 native cases passed across the main run and component retries after worker startup timeouts. Placement and application guard tests passed. The five-role browser run reached placement completion and exposed missing semantic labels. The final build restored those labels and passed both focused hub and completed-placement tests. The entire five-role scenario has no clean pass on the final build. Desktop and mobile visual checks covered student, application, progress, and attendance views.

### Phase 1

Lint, TypeScript, and the production build passed. The native suite passed 129 cases before one worker startup timeout. An isolated retry passed the remaining three component cases. Five targeted browser tests passed on the final build, including the journey, role metrics, directory controls, placement-year scope, and rendered hours. The earlier student directory filter matrix passed. Desktop and mobile screenshot review covered the coordinator overview, student journey, and student directory. Evidence is self-verified. Full accessibility conformance and the previously intermittent lifecycle scenario remain open.
