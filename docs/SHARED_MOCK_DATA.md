# Shared mock data for 14 December 2026

Use the unified login at https://pup-intrack.vercel.app/. Find existing synthetic login passwords in the local ignored file `.env.supabase-test.json`. These are shared examples. Actions change what other testers see.

| Login prefix at example.test | What to test |
| --- | --- |
| student | Active BSIT placement, pending attendance, weekly report and requirement |
| student2 | Open shift, rejected weekly report and returned document. Close or cancel the sample shift before starting another. |
| student3, student4, student5 | Completed eight-hour exercises with paired assessments and certificate records |
| supervisor | Five assigned placements, attendance and weekly reviews |
| faculty | Review 28 submissions, inspect pending or returned documents and view progress |
| company | Ten application decisions in history, a posting awaiting company approval |
| coordinator | Five placements, company agreements and a posting awaiting coordinator review |

There are five accepted and five rejected applications. To practice a new decision, activate a pending student, submit their prerequisite documents, have the assigned Faculty Adviser accept them and apply for an active BSIT posting.

## Pending student activation

The five new students use lab-student1 through lab-student5 at example.test. Find the number and default password for each in the local ignored file `.env.seed-activation.json`. Use Activate Account. These temporary values expire on 15 December 2026 at approximately 11:26 AM Manila time. Activation consumes the registration. The other new staff and faculty profiles are pending directory examples without Auth logins.

## Verification

Use `supabase/review/seed-checks.sql` in the shared mock SQL Editor. Its final two result sets should be empty. The daily total excludes weekly summaries. All 33 application tables had records after seeding, including the 16 private workflow tables. Three completed exercises use short training targets to make the completion path testable. The two active placements use 400 hours. There is one open shift and three certificates. Seeded documents are explicitly synthetic text samples.

The one-time utility `scripts/seed-shared-mock.mjs` expects the original shared demo baseline. It skips an installed dataset. With the configured local environment, `node --env-file=.env.local scripts/seed-shared-mock.mjs` rehearses the original insert transaction with temporary Storage files. The `--apply` option persists it. PostgreSQL sequences can advance during rollback. Storage is external to the SQL transaction. Check cleanup messages on any interruption. Do not remove the marker company to reset data. Keep all environment files local.
