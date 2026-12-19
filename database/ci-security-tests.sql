\set ON_ERROR_STOP on
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select public.v2_record_play('00000000-0000-4000-8000-000000000011','abcdefghijk','Synthetic track','Artist','Other',now());
select public.v2_record_play('00000000-0000-4000-8000-000000000011','abcdefghijk','Synthetic track','Artist','Other',now());
select public.v2_record_play('00000000-0000-4000-8000-000000000012','abcdefghijk','Synthetic track','Artist','Other',now());
do $$ begin
 if (select count(*) from public.v2_songs)<>1 or (select play_count from public.v2_songs)<>2 or (select count(*) from public.v2_play_events)<>2 then raise exception 'Idempotency failed'; end if;
 begin update public.v2_songs set play_count=999; raise exception 'Direct counter write allowed'; exception when insufficient_privilege then null; end;
end $$;
update public.v2_songs set is_favorite=true;
insert into public.v2_playlists(id,name) values('00000000-0000-4000-8000-000000000031','Owner A');
insert into public.v2_playlist_songs(playlist_id,song_id) select '00000000-0000-4000-8000-000000000031',id from public.v2_songs;
reset role;
select set_config('test.owner_a_song',(select id::text from public.v2_songs where user_id='00000000-0000-4000-8000-000000000001'),false);
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ begin
 if exists(select 1 from public.v2_songs) or exists(select 1 from public.v2_play_events) or exists(select 1 from public.v2_playlists) or exists(select 1 from public.v2_playlist_songs) then raise exception 'Cross-account disclosure'; end if;
 update public.v2_songs set is_favorite=false;
 if found then raise exception 'Cross-account update'; end if;
 begin insert into public.v2_playlists(user_id,name) values('00000000-0000-4000-8000-000000000001','forged'); raise exception 'Forged owner accepted'; exception when insufficient_privilege then null; end;
end $$;
select public.v2_record_play('00000000-0000-4000-8000-000000000011','abcdefghijk','Synthetic track','Artist','Other',now());
insert into public.v2_playlists(id,name) values('00000000-0000-4000-8000-000000000032','Owner B');
do $$ begin
 if (select play_count from public.v2_songs)<>1 then raise exception 'Wrong user counter'; end if;
 begin insert into public.v2_playlist_songs(playlist_id,song_id) values('00000000-0000-4000-8000-000000000032',current_setting('test.owner_a_song')::uuid); raise exception 'Cross-owner membership accepted'; exception when foreign_key_violation then null; end;
end $$;
reset role;
set role anon;
do $$ begin
 begin perform 1 from public.v2_songs; raise exception 'Anonymous read allowed'; exception when insufficient_privilege then null; end;
 begin perform public.v2_record_play('00000000-0000-4000-8000-000000000013','abcdefghijk','Synthetic track','Artist','Other',now()); raise exception 'Anonymous RPC allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'All synthetic database security and recording tests passed' as result;
