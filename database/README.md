# YTTrack 2.0 development database

**Do not run these files against the production Supabase project.** v2 tables are additive and remain separate from the existing songs, playlists and playlist_songs tables. No actual legacy data has been copied.

The development schema uses per-account song metadata instead of a shared catalog: a shared row's existence could reveal listening information, and retaining the song shape keeps the dashboard compatible. Revisit catalog normalization only after privacy-aware design. Individual events contain only a video ID and time, not repeated metadata.

CI uses a disposable Postgres 17 service with synthetic auth roles. It exercises constraints, RLS, ownership, event retry/idempotency and direct counter-write denial. This does not test Supabase Auth/OAuth or the hosted Data API. For a real test project, apply v2-schema.sql only to an empty, disposable Supabase project; never apply ci-auth-fixture.sql to Supabase.

Production migration is explicitly withheld. Before cutover: export verified private backups, create the authenticated owner's account, pause v1 writes, copy legacy data with preserved IDs/timestamps/counts (set both play_count and legacy_play_count to original count), assign existing playlists/memberships to the same verified user, and compare counts/IDs/play sums. Do not invent event timestamps. Revoke legacy anonymous grants and permissive policies and privileged RPC execution only at coordinated switch-over. Keep legacy data locked for rollback; do not disclose it to new accounts. Re-run security advisors and account isolation tests before enabling signups.
