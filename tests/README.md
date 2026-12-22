# Tests
`npm run test:security` checks the rules in the database, the payment and messaging functions, and the screens. Everything runs on this computer with made-up people: nothing touches Supabase, Stripe or GHL.

Needs Postgres 16, Playwright, and these on the PATH (or named in `DENO` and `POSTGREST`): deno, postgrest.
To see a test fail without the fix: `UPTO=0037 node --test tests/security/db.test.mjs`.

`npm run test:back` checks the back button on every screen at phone size, and that a form sent twice is saved once. Same needs, without deno and postgrest.

Before each release run `node tests/version.mjs 2026-12-23a` (today's date and a letter).
