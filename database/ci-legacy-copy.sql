\set ON_ERROR_STOP on
-- Disposable PostgreSQL CI only. Not for a Supabase project.
begin;
alter table auth.users add column email_confirmed_at timestamptz;
create table auth.identities(user_id uuid references auth.users(id),provider text not null);
create table public.songs(id uuid primary key,video_id text not null,title text not null,channel text,yt_url text,genre text,play_count integer,is_favorite boolean,last_played_at timestamptz,created_at timestamptz);
create table public.playlists(id uuid primary key,name text not null,icon text,created_at timestamptz);
create table public.playlist_songs(id uuid primary key,playlist_id uuid,song_id uuid,added_at timestamptz);
select set_config('yttrack.migration_owner',gen_random_uuid()::text,true);
select set_config('yttrack.test_other',gen_random_uuid()::text,true);
select set_config('yttrack.test_event',gen_random_uuid()::text,true);
insert into auth.users(id,email_confirmed_at) values(current_setting('yttrack.migration_owner')::uuid,now()),(current_setting('yttrack.test_other')::uuid,now());
insert into auth.identities values(current_setting('yttrack.migration_owner')::uuid,'google');
insert into public.songs select gen_random_uuid(),lpad(n::text,11,'0'),'Synthetic track '||n,'Synthetic artist','https://www.youtube.com/watch?v='||lpad(n::text,11,'0'),'Other',5,n=1,now()-interval '1 day',now()-interval '30 days' from generate_series(1,1503) n;
insert into public.playlists values(gen_random_uuid(),'Synthetic favorites','🎵',now());
insert into public.playlist_songs select gen_random_uuid(),p.id,s.id,now() from public.playlists p cross join public.songs s where s.video_id='00000000001';
\ir legacy-copy.sql
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('yttrack.migration_owner'),true);
do $$ begin
 if (select count(*) from public.v2_songs)<>1503 or (select sum(play_count) from public.v2_songs)<>7515 or (select count(*) from public.v2_songs where is_favorite)<>1 or (select count(*) from public.v2_playlists)<>1 or (select count(*) from public.v2_playlist_songs)<>1 or exists(select 1 from public.v2_play_events) then raise exception 'Migration or RLS counts failed'; end if;
end $$;
select public.v2_record_play(current_setting('yttrack.test_event')::uuid,'00000000001','Synthetic track 1','Synthetic artist','Other',now());
select public.v2_record_play(current_setting('yttrack.test_event')::uuid,'00000000001','Synthetic track 1','Synthetic artist','Other',now());
do $$ begin
 if (select sum(play_count) from public.v2_songs)<>7516 or (select sum(legacy_play_count) from public.v2_songs)<>7515 or (select count(*) from public.v2_play_events)<>1 then raise exception 'Repeat play after migration failed'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('yttrack.test_other'),true);
do $$ begin
 if exists(select 1 from public.v2_songs) or exists(select 1 from public.v2_play_events) or exists(select 1 from public.v2_playlists) or exists(select 1 from public.v2_playlist_songs) then raise exception 'Cross-account disclosure'; end if;
end $$;
reset role;
rollback;
select 'Legacy copy regression passed and rolled back' as result;
