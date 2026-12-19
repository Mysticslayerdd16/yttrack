# YTTrack 2.0 (development, not released)

The existing main branch and live project remain untouched. This branch does not connect to the production Supabase URL and does not trigger the main-branch GitHub Pages workflow.

## Test setup
- Disposable Postgres service in GitHub Actions tests synthetic users, database constraints, RLS and event idempotency. No hosted Supabase or real user records are used.
- Hosted integration testing still requires a confirmed free test Supabase project and Google OAuth configuration. Do not repurpose an inactive project without the owner's permission.
- Apply database/v2-schema.sql to the **test project only**. Enable Google Auth in the test project: register the Google web client and exact callback from Supabase, set the dashboard redirect and the Chrome extension redirect from chrome.identity.getRedirectURL('oauth'). Keep Google client secret inside Supabase, not in Git. Add the two tester accounts if Google consent is in testing.
- Copy dashboard/.env.example to dashboard/.env.local and populate the test project URL and public/publishable key. npm install and npm start in dashboard.
- Update extension/config.js with the same test URL, public key and dashboard URL; load the unpacked extension. No secret key. Sign in independently to dashboard and extension using the same Google account.
- Verify account A and B both play the same track, receive independent counts, see no other account's tracks or playlists, and that signing out stops tracking. Verify offline queue retries, browser restart, OAuth refresh, favorite changes and playlist membership.
- No pre-v2 event timestamps will be fabricated. Lifetime counts will include the legacy aggregate; date filters and event timeline are new-event-only.
- See database/README.md for cutover safeguards. Production migration, Google OAuth integration verification, account export/delete UI, fully public rollout and dedicated catalog normalization remain future approval/testing steps.
