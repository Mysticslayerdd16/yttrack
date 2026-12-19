# YTTrack 2.0

Account-based YouTube music tracking using the Chrome extension, Supabase Auth and the GitHub Pages dashboard.

## Installation (after production cutover is announced)

1. Download the release branch archive or the released ZIP, then extract it.
2. Open `chrome://extensions`, enable Developer mode, and load the unpacked `extension` folder. Disable the old production extension and the DEV extension in that Chrome profile before enabling the release. The production extension has a fixed manifest public key, so its unpacked ID should be consistent across installs. Use the separate production folder.
3. Verify the new extension ID on chrome://extensions: `egnkgkccdligcbfmghnllahnpgjeleip`. The project administrator must allow the exact URL `https://egnkgkccdligcbfmghnllahnpgjeleip.chromiumapp.org/oauth`. If the ID differs, stop and contact the maintainer. This fixed unpacked ID does not require or imply Chrome Web Store publishing.
4. Sign into the extension with Google. Sign into [your dashboard](https://mysticslayerdd16.github.io/yttrack/) with the same Google account. No local Node.js installation is required.
5. Refresh the YouTube tab after installing/reloading the extension and play a song. The extension's Last tracked and Playback diagnostics show its state.

Each account sees only its own listening history. Lifetime counts include migrated legacy aggregates; date-based analytics use individually captured v2 events. No legacy event timestamps are invented.

Project development and migration instructions are in V2-DEVELOPMENT.md and database/README.md. Do not run database scripts as an end user. The public production API key is not a secret. Never use a service-role key in the extension or dashboard.
