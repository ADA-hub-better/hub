# Tests
`npm test` runs every suite below, four files at a time, in about 3 minutes. It needs everything the security suite needs, and the full git history. A file still running after 5 minutes is stopped and counts as failed (`TEST_LIMIT=600` allows 600 seconds).

`npm run test:security` checks the rules in the database, the payment and messaging functions, and the screens. Everything runs on this computer with made-up people: nothing touches Supabase, Stripe or GHL.

Needs Postgres 16, Playwright, and these on the PATH (or named in `DENO` and `POSTGREST`): deno, postgrest.
To see a test fail without the fix: `UPTO=0037 node --test tests/security/db.test.mjs`.

`npm run test:back` checks the back button on every screen at phone size, and that a form sent twice is saved once. Same needs, without deno and postgrest.

`npm run test:speed` checks that the faster paths give the same answers, and that pages only download what they use.

`npm run test:privacy` checks consent, photo answers, opting out, deleting a family and clearing old copies, with a pretend GHL and Claude. Same needs as security.

`npm run test:limits` checks the daily limits on texts, emails, Claude and event photos, and the off switches, with a pretend GHL and Claude, so it costs nothing. Same needs as security.

`npm run test:features` checks the Instructor hub (who may read, change and delete lessons), and the skip link, light and dark (including readable text), show password, marked boxes, common questions and ad links, on a phone and by keyboard. It also checks the colour levels and the joining form: who may do what, and every step on the screen. Same needs as security, without deno and postgrest.

Each suite makes its own database, so to run them side by side give each its own `PGPORT` and `PGDIR`.

## Releasing

1. Edit files in `site/`, then `npm install` (once) and `npm run build 2026-12-23a` (today's date and a letter). It writes `site/a/`, the smaller copies the pages load.
2. Run the tests (`npm test`) and commit.
3. `tools/release.sh`: runs every test first and stops, with nothing released, if one fails or the tests cannot run on this computer. Then it puts the new `site/a/` files live first, waits for them, then the pages, so no visitor gets a page without its scripts.
