# YTTrack 2.0 (development, not released)

This branch is configured for the isolated free YTTrack-Dev project. The existing main branch, GitHub Pages deployment and production Supabase data must remain untouched.

## Run the test dashboard

1. If Node.js is unavailable, open the latest successful [development workflow](https://github.com/Mysticslayerdd16/yttrack/actions/workflows/v2-test.yml) and download the `yttrack-dev-dashboard` artifact. Extract it; if Python 3 is installed on Windows, double-click `start-dashboard-dev.bat`. Otherwise run `python -m http.server 3000 --bind 127.0.0.1` in the extracted folder. Keep the terminal open; visit http://localhost:3000/.
2. Developers with Node.js may instead download this branch and run `npm install` and `npm start` in `dashboard`. Do not accept an alternate port.
3. In [YTTrack-Dev Auth URL Configuration](https://supabase.com/dashboard/project/diucsghygfacyknkcvny/auth/url-configuration), set Site URL to `http://localhost:3000` and add `http://localhost:3000/` to Redirect URLs.
4. The Google web OAuth client redirect URI must be `https://diucsghygfacyknkcvny.supabase.co/auth/v1/callback`. The Google client secret belongs only in Supabase. Add both tester Google accounts to the consent screen if in testing.
5. Click Continue with Google. The dashboard uses the development-only public API configuration in `dashboard/.env.development`.

## Test the extension

1. Use a separate Chrome profile if possible, so the existing production extension remains installed and is not simultaneously tracking the same playback.
2. Go to `chrome://extensions`, enable Developer mode, and Load unpacked using the extracted `extension` folder.
3. Find YTTrack DEV and copy its extension ID from that page.
4. In the same development Supabase Auth URL Configuration add an exact Redirect URL: `https://YOUR_EXTENSION_ID.chromiumapp.org/oauth` (replace YOUR_EXTENSION_ID with the actual ID). No wildcard.
5. Click the extension and sign in with the same Google account as the dashboard. Play music on YouTube or YouTube Music and check the dashboard. Dashboard and extension sign-in are independent. Logout stops new tracking, and queued records stay tied to their original account.

## Test cases

- Sign into A and B independently; play the same tracked song with each. Verify independent play counts and no leakage of track data, favorites or playlists.
- Verify offline queue retries, browser restart, OAuth refresh, favorite changes and playlist membership.
- The hosted dev schema is already installed and tested with rollback-only synthetic users; no need to rerun the schema.
- GitHub Actions runs disposable PostgreSQL security/idempotency tests, extension syntax and dashboard build. These are not a substitute for real browser/OAuth testing.
- No pre-v2 event timestamps will be fabricated. Lifetime counts will include legacy aggregates after an approved migration; date filters and event timeline are new-event-only.

## Security and cutover

Only a public/publishable development API key is included in client configuration; no service-role key or Google secret. RLS and ownership checks enforce access. The development extension's Supabase host permission is restricted to YTTrack-Dev. The app additionally blocks the production project. See database/README.md for cutover safeguards. Production migration, real OAuth integration verification, account export/delete UI, rollout and dedicated catalog normalization remain future approval/testing steps.
