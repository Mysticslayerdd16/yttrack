-- Development schema only. Never run on the live project before approval.
-- New names intentionally leave the legacy v1 tables untouched.
begin;
create table public.v2_songs (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 video_id text not null check (length(video_id) between 1 and 32),
 title text not null check (length(title) between 1 and 500),
 channel text, yt_url text, genre text,
 play_count bigint not null default 0 check (play_count >= 0),
 legacy_play_count bigint not null default 0 check (legacy_play_count >= 0 and legacy_play_count <= play_count),
 is_favorite boolean not null default false,
 last_played_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 unique(user_id,video_id), unique(user_id,id)
);
create table public.v2_play_events (
 id uuid not null,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 video_id text not null,
 played_at timestamptz not null,
 primary key(user_id,id),
 foreign key(user_id,video_id) references public.v2_songs(user_id,video_id) on delete cascade deferrable initially deferred
);
create table public.v2_playlists (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check(length(name) between 1 and 200),
 icon text default '🎵',
 created_at timestamptz not null default now(),
 unique(user_id,id)
);
create table public.v2_playlist_songs (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 playlist_id uuid not null,
 song_id uuid not null,
 added_at timestamptz not null default now(),
 foreign key(user_id,playlist_id) references public.v2_playlists(user_id,id) on delete cascade,
 foreign key(user_id,song_id) references public.v2_songs(user_id,id) on delete cascade,
 unique(user_id,playlist_id,song_id)
);
create index v2_songs_owner_recent_idx on public.v2_songs(user_id,last_played_at desc);
create index v2_events_owner_time_idx on public.v2_play_events(user_id,played_at);
create index v2_events_owner_video_idx on public.v2_play_events(user_id,video_id);
create index v2_playlist_songs_owner_song_idx on public.v2_playlist_songs(user_id,song_id);

alter table public.v2_songs enable row level security;
alter table public.v2_play_events enable row level security;
alter table public.v2_playlists enable row level security;
alter table public.v2_playlist_songs enable row level security;
revoke all on public.v2_songs,public.v2_play_events,public.v2_playlists,public.v2_playlist_songs from public, anon, authenticated;

-- Keep play count and event writes behind the RPC. User may only edit favorite status.
grant select, update(is_favorite) on public.v2_songs to authenticated;
grant select on public.v2_play_events to authenticated;
grant select,insert,update(name,icon),delete on public.v2_playlists to authenticated;
grant select,insert,delete on public.v2_playlist_songs to authenticated;
create policy v2_songs_read on public.v2_songs for select to authenticated using ((select auth.uid())=user_id);
create policy v2_songs_favorite on public.v2_songs for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy v2_events_read on public.v2_play_events for select to authenticated using ((select auth.uid())=user_id);
create policy v2_playlists_read on public.v2_playlists for select to authenticated using ((select auth.uid())=user_id);
create policy v2_playlists_add on public.v2_playlists for insert to authenticated with check ((select auth.uid())=user_id);
create policy v2_playlists_edit on public.v2_playlists for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy v2_playlists_delete on public.v2_playlists for delete to authenticated using ((select auth.uid())=user_id);
create policy v2_members_read on public.v2_playlist_songs for select to authenticated using ((select auth.uid())=user_id);
create policy v2_members_add on public.v2_playlist_songs for insert to authenticated with check ((select auth.uid())=user_id);
create policy v2_members_delete on public.v2_playlist_songs for delete to authenticated using ((select auth.uid())=user_id);

-- Internal definer is deliberately in a non-exposed schema, with fixed search_path
-- and identity derived only from the authenticated JWT. Public RPC is invoker.
create schema if not exists yttrack_private;
revoke all on schema yttrack_private from public, anon, authenticated;
grant usage on schema yttrack_private to authenticated;
create function yttrack_private.record_play(p_event_id uuid,p_video_id text,p_title text,p_channel text,p_genre text,p_played_at timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare owner_id uuid := auth.uid(); inserted integer;
begin
 if owner_id is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_event_id is null or p_played_at is null or p_played_at > now() + interval '5 minutes' 
    or p_video_id is null or p_video_id !~ '^[A-Za-z0-9_-]{11}$'
    or p_title is null or length(p_title) not between 1 and 500
    or length(coalesce(p_channel,'')) > 500 or length(coalesce(p_genre,'')) > 100 then
   raise exception 'Invalid play event' using errcode='22023';
 end if;
 insert into public.v2_play_events(id,user_id,video_id,played_at)
 values(p_event_id,owner_id,p_video_id,p_played_at)
 on conflict(user_id,id) do nothing;
 get diagnostics inserted = row_count;
 if inserted = 0 then return false; end if;
 insert into public.v2_songs(user_id,video_id,title,channel,yt_url,genre,play_count,last_played_at,created_at)
 values(owner_id,p_video_id,p_title,p_channel,'https://www.youtube.com/watch?v='||p_video_id,p_genre,1,p_played_at,p_played_at)
 on conflict(user_id,video_id) do update
 set play_count=public.v2_songs.play_count+1,
     last_played_at=greatest(public.v2_songs.last_played_at,excluded.last_played_at);
 return true;
end $$;
revoke all on function yttrack_private.record_play(uuid,text,text,text,text,timestamptz) from public, anon, authenticated;
grant execute on function yttrack_private.record_play(uuid,text,text,text,text,timestamptz) to authenticated;
create function public.v2_record_play(p_event_id uuid,p_video_id text,p_title text,p_channel text,p_genre text,p_played_at timestamptz)
returns boolean language sql security invoker set search_path='' as $$
 select yttrack_private.record_play(p_event_id,p_video_id,p_title,p_channel,p_genre,p_played_at)
$$;
revoke all on function public.v2_record_play(uuid,text,text,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.v2_record_play(uuid,text,text,text,text,timestamptz) to authenticated;
-- Local PostgreSQL CI creates the supabase_realtime publication before applying.
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
   alter publication supabase_realtime add table public.v2_songs, public.v2_play_events;
 end if;
end $$;
commit;
