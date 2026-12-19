-- YTTrack v2 legacy copy. NOT approved for production execution.
-- Run only inside an explicit transaction after legacy writers are stopped and backups verified.
-- Set LOCAL yttrack.migration_owner to the independently verified production Google user's UUID.
-- Intentionally refuses to merge into an existing v2 history; investigate rather than retry blindly.
lock table public.songs, public.playlists, public.playlist_songs in share mode;
lock table public.v2_songs, public.v2_playlists, public.v2_playlist_songs, public.v2_play_events in share row exclusive mode;
do $migration$
declare
  owner_id uuid := nullif(current_setting('yttrack.migration_owner',true),'')::uuid;
  src_tracks bigint; src_plays numeric; src_lists bigint; src_members bigint;
begin
  if owner_id is null or not exists (
    select 1 from auth.users u join auth.identities i on i.user_id=u.id
    where u.id=owner_id and i.provider='google' and u.email_confirmed_at is not null
  ) then raise exception 'Select the independently verified Google account first'; end if;
  if exists(select 1 from public.v2_songs where user_id=owner_id)
    or exists(select 1 from public.v2_playlists where user_id=owner_id)
    or exists(select 1 from public.v2_playlist_songs where user_id=owner_id)
    or exists(select 1 from public.v2_play_events where user_id=owner_id)
  then raise exception 'Target account already has v2 data; refusing copy'; end if;

  select count(*),coalesce(sum(play_count),0) into src_tracks,src_plays from public.songs;
  select count(*) into src_lists from public.playlists;
  select count(*) into src_members from public.playlist_songs;
  if src_tracks=0 then raise exception 'Legacy source is empty; aborting'; end if;

  insert into public.v2_songs(id,user_id,video_id,title,channel,yt_url,genre,play_count,legacy_play_count,is_favorite,last_played_at,created_at)
  select id,owner_id,video_id,title,channel,yt_url,genre,play_count,play_count,is_favorite,last_played_at,created_at from public.songs;
  insert into public.v2_playlists(id,user_id,name,icon,created_at)
  select id,owner_id,name,icon,created_at from public.playlists;
  insert into public.v2_playlist_songs(id,user_id,playlist_id,song_id,added_at)
  select id,owner_id,playlist_id,song_id,added_at from public.playlist_songs;

  if (select count(*) from public.v2_songs where user_id=owner_id)<>src_tracks
    or (select coalesce(sum(play_count),0) from public.v2_songs where user_id=owner_id)<>src_plays
    or (select coalesce(sum(legacy_play_count),0) from public.v2_songs where user_id=owner_id)<>src_plays
    or (select count(*) from public.v2_playlists where user_id=owner_id)<>src_lists
    or (select count(*) from public.v2_playlist_songs where user_id=owner_id)<>src_members
    or exists(select 1 from public.v2_play_events where user_id=owner_id)
  then raise exception 'Migration reconciliation failed'; end if;

  if exists (
    select id,video_id,title,channel,yt_url,genre,play_count::bigint,play_count::bigint,is_favorite,last_played_at,created_at from public.songs
    except all
    select id,video_id,title,channel,yt_url,genre,play_count,legacy_play_count,is_favorite,last_played_at,created_at from public.v2_songs where user_id=owner_id
  ) or exists (
    select id,name,icon,created_at from public.playlists except all
    select id,name,icon,created_at from public.v2_playlists where user_id=owner_id
  ) or exists (
    select id,playlist_id,song_id,added_at from public.playlist_songs except all
    select id,playlist_id,song_id,added_at from public.v2_playlist_songs where user_id=owner_id
  ) then raise exception 'Exact field comparison failed'; end if;
  raise notice 'Reconciled % tracks, % legacy plays, % playlists, % memberships; no invented events',src_tracks,src_plays,src_lists,src_members;
end $migration$;
