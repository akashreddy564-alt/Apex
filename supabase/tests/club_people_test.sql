-- Who can get into a club, what each role can do, and what happens when they go.
\i club_kit.sql

-- ---------------- the switch ------------------------------------------
update apex_private.features set enabled = false;
select t.me(1);
select t.ok(public.my_clubs() is null, 'off: no clubs');
select t.ok(public.club_home(current_setting('t.slug')) is null, 'off: no page');
select t.refused($$select public.create_club('New', '', 'UTC')$$, 'switched off');
select t.refused($$select public.create_club_invite(t.club())$$, 'switched off');
select t.refused($$select public.save_imports('[]')$$, 'switched off');
reset role;
update apex_private.features set enabled = true;

-- ---------------- tables are shut, functions ask who you are ----------
create temp table club_tables as select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and (relname like 'club%' or relname in ('hike_searches', 'hike_preferences'));
select t.ok((select count(*) >= 16 from club_tables), 'every club table is checked');
select t.eq((select count(*)::int from club_tables x join pg_class c on c.relname = x.relname and c.relnamespace = 'public'::regnamespace where not c.relrowsecurity), 0, 'row security on');
select t.eq((select count(*)::int from club_tables x, unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update', 'delete', 'truncate']) p where has_table_privilege(r, 'public.' || x.relname, p)), 0, 'nobody touches a table directly');
select t.eq((select string_agg(p.proname, ',') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname ~ 'club|import|shortlist|hike_search|route_note|my_history|my_answers|answer|hike_note|board_by|hike_setup|hike_pref'
  and p.proname not in ('clubs_enabled') and has_function_privilege('anon', p.oid, 'execute')), null, 'signed-out visitors run nothing');
select t.eq((select string_agg(p.proname, ',') from pg_proc p where p.pronamespace = 'apex_private'::regnamespace and p.proname = any (array['role_level', 'club_level', 'need_level', 'need_account', 'club_did', 'close_functions',
  'hold_figures', 'publish_figures', 'hide_figures', 'live_answers', 'hike_sums', 'route_again', 'route_json', 'hike_json', 'like_hikes', 'catalog_trail', 'whole_hike', 'trail_board_by'])
  and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))), null, 'nor do members run the inside ones');
select t.eq((select string_agg(p.proname, ',') from pg_proc p where p.pronamespace in ('public'::regnamespace, 'apex_private'::regnamespace) and p.prosecdef and p.proname ~ 'club|import|shortlist|figures'
  and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')), null, 'every one fixes its search path');

-- ---------------- asking to join --------------------------------------
select t.me(1);
select set_config('t.link', public.create_club_invite(t.club(), 'Spring table', 14), false);
select t.ok(current_setting('t.link') ~ '^[A-Za-z0-9_-]{32}$', 'a long secret');
reset role;
select t.eq((select count(*)::int from public.club_invites i where i::text like '%' || current_setting('t.link') || '%'), 0, 'only a digest is kept');
select t.as_user(null);
select t.refused($$select public.ask_to_join(current_setting('t.link'))$$, 'permission denied');
select t.me(20);
select t.eq(public.ask_to_join('nope') ->> 'state', 'unknown', 'a wrong link');
select t.eq(public.ask_to_join(repeat('a', 32)) ->> 'state', 'unknown', 'a made-up link');
select t.eq(public.ask_to_join(current_setting('t.link')) ->> 'state', 'asked', 'asks');
select t.ok(public.ask_to_join(current_setting('t.link'))::text !~* 'lantern|slug|name', 'and learns nothing about the club');
select t.eq(public.ask_to_join(current_setting('t.link')) ->> 'state', 'waiting', 'asking twice is one request');
select t.ok(public.my_clubs()::text !~* 'lantern', 'nor from their own list');
select t.ok(public.club_home(current_setting('t.slug')) is null, 'pending people see nothing');
select t.ok(public.club_people_list(t.club()) is null and public.club_settings(current_setting('t.slug')) is null, 'no people, no settings');
select t.refused($$select public.answer_club_request(t.club(), t.id(20), true)$$, 'nothing here');
select t.me(1);
select t.eq((public.club_people_list(t.club(), 'pending') ->> 'total')::int, 1, 'the owner sees one request');
select t.ok(public.club_people_list(t.club(), 'pending')::text !~ '@', 'without an email');
select public.answer_club_request(t.club(), t.id(20), false);
select t.refused($$select public.answer_club_request(t.club(), t.id(20), true)$$, 'already answered');
select t.me(20);
select t.ok(public.club_home(current_setting('t.slug')) is null, 'a no lets nobody in');
select t.eq(public.ask_to_join(current_setting('t.link')) ->> 'state', 'asked', 'they can ask again after a no');
select public.withdraw_club_request(public.my_clubs() #>> '{requests,0,ref}');
select t.eq(jsonb_array_length(public.my_clubs() -> 'requests'), 0, 'or take it back');
select t.eq(public.ask_to_join(current_setting('t.link')) ->> 'state', 'asked', 'and ask once more');
select t.me(1);
select public.answer_club_request(t.club(), t.id(20), true);
select t.me(20);
select t.eq(public.club_home(current_setting('t.slug')) ->> 'role', 'member', 'a yes lets them in');
select t.eq(public.ask_to_join(current_setting('t.link')) ->> 'state', 'member', 'the link says so');
select t.ok(public.club_home(current_setting('t.slug'))::text !~* 'hiker', 'no names on the front page');

-- ---------------- links that stopped -----------------------------------
select t.me(1);
select public.revoke_club_invite(t.club(), (select id from public.club_invites_list(t.club())));
select t.me(19);
select t.eq(public.ask_to_join(current_setting('t.link')) ->> 'state', 'revoked', 'turned off');
reset role;
update public.club_invites set revoked_at = null, created_at = now() - interval '20 days', expires_at = now() - interval '1 second';
select t.me(19);
select t.eq(public.ask_to_join(current_setting('t.link')) ->> 'state', 'expired', 'run out');
select t.me(1);
select t.refused($$select public.create_club_invite(t.club(), '', 61)$$, '1 to 60 days');
select t.refused($$select public.create_club_invite(t.club(), '', null)$$, '1 to 60 days');

-- ---------------- what each role can do --------------------------------
reset role;
select t.join(t.club(), 2, 'admin'), t.join(t.club(), 3, 'leader'), t.join(t.club(), n) from generate_series(4, 4) n;
select t.join(t.club(), n) from generate_series(5, 12) n;
select t.join(t.other(), 22, 'leader');
create temp table tries (who integer, sql text, why text);
insert into tries select w.who, x.sql, case when w.who in (20, 4) then 'Only the club''s ' || x.needs when w.who = 3 and x.needs = 'leaders' then null when w.who = 3 then 'Only the club''s ' || x.needs else 'Nothing here' end
from (values (4), (3), (22), (19)) w(who), (values
  ($$select public.save_club_route(t.club(), '{"name": "Hill", "distance_m": 5000}')$$, 'leaders'),
  ($$select public.save_hike_search('Easy', '{}', t.club())$$, 'leaders'),
  ($$select public.create_club_invite(t.club())$$, 'admins'),
  ($$select public.update_club(t.club(), '{"name": "Mine now"}')$$, 'admins'),
  ($$select public.answer_club_request(t.club(), t.id(19), true)$$, 'admins'),
  ($$select public.set_club_role(t.club(), t.id(4), 'admin')$$, 'admins'),
  ($$select public.remove_from_club(t.club(), t.id(5))$$, 'admins'),
  ($$select public.let_ask_again(t.club(), t.id(5))$$, 'admins'),
  ($$select public.offer_club(t.club(), t.id(4))$$, 'owner'),
  ($$select public.archive_club(t.club())$$, 'owner')) x(sql, needs);
grant select on tries to public;
do $$ declare r record; begin
  for r in select * from tries where why is not null loop
    perform t.me(r.who); perform t.refused(r.sql, r.why); reset role;
  end loop; end $$;
select t.eq((select count(*)::int from tries where why is not null), 38, 'every refusal was tried');
-- Leaders and members can't read what admins read.
select t.me(3);
select t.ok(public.club_people_list(t.club()) is null and public.club_settings(current_setting('t.slug')) is null, 'a leader sees no people');
select t.eq((select count(*)::int from public.club_invites_list(t.club())), 0, 'nor links');
-- Admins stop at other admins and the owner.
select t.me(2);
select t.refused($$select public.set_club_role(t.club(), t.id(4), 'admin')$$, 'owner can do that');
select t.refused($$select public.set_club_role(t.club(), t.id(4), 'owner')$$, 'no such role');
select t.refused($$select public.set_club_role(t.club(), t.id(1), 'member')$$, 'hand the club over');
select t.refused($$select public.remove_from_club(t.club(), t.id(1))$$, 'owner can do that');
select t.refused($$select public.remove_from_club(t.club(), t.id(2))$$, 'leave the club');
select t.refused($$select public.archive_club(t.club())$$, 'owner can do that');
select public.set_club_role(t.club(), t.id(4), 'leader');
select public.set_club_role(t.club(), t.id(4), 'member');
select t.refused($$select public.set_club_role(t.other(), t.id(22), 'member')$$, 'nothing here');

-- ---------------- leaving and being removed ----------------------------
select public.remove_from_club(t.club(), t.id(20));
select t.me(20);
select t.ok(public.club_home(current_setting('t.slug')) is null, 'shut out at once');
select t.me(2);
select set_config('t.link', public.create_club_invite(t.club()), false);
select t.me(20);
select t.eq(public.ask_to_join(current_setting('t.link')) ->> 'state', 'removed', 'an old friend''s link doesn''t get them back');
select t.me(2);
select public.let_ask_again(t.club(), t.id(20));
select t.me(20);
select t.eq(public.ask_to_join(current_setting('t.link')) ->> 'state', 'asked', 'after an admin allows it, they can ask');
select t.ok(public.club_home(current_setting('t.slug')) is null, 'which still isn''t a yes');
select public.leave_club(t.club());
select t.me(5);
select public.leave_club(t.club());
select public.leave_club(t.club());
select t.ok(public.club_home(current_setting('t.slug')) is null, 'left');
select t.eq(public.ask_to_join(current_setting('t.link')) ->> 'state', 'asked', 'and has to ask to come back');
select t.me(1);
select t.refused($$select public.leave_club(t.club())$$, 'hand the club over');

-- ---------------- handing over ------------------------------------------
select public.offer_club(t.club(), t.id(2));
reset role;
select t.eq((select user_id from public.club_people where club_id = t.club() and role = 'owner'), t.id(1), 'an offer changes nothing');
select t.me(4);
select t.refused($$select public.answer_club_offer(t.club(), true)$$, 'taken back or has run out');
select t.me(2);
select public.answer_club_offer(t.club(), false);
select t.refused($$select public.answer_club_offer(t.club(), true)$$, 'taken back or has run out');
select t.me(1);
select public.offer_club(t.club(), t.id(2));
select public.offer_club(t.club(), null);
select t.me(2);
select t.refused($$select public.answer_club_offer(t.club(), true)$$, 'taken back or has run out');
select t.me(1);
select public.offer_club(t.club(), t.id(2));
reset role;
update public.club_offers set expires_at = now() - interval '1 minute';
select t.me(2);
select t.refused($$select public.answer_club_offer(t.club(), true)$$, 'taken back or has run out');
select t.me(1);
select public.offer_club(t.club(), t.id(2));
select t.me(2);
select public.answer_club_offer(t.club(), true);
reset role;
select t.eq((select string_agg(p.role, ',' order by p.user_id) from public.club_people p where p.club_id = t.club() and p.user_id in (t.id(1), t.id(2))), 'admin,owner', 'one owner, and the old one is an admin');
select t.refused($$update public.club_people set role = 'owner' where club_id = t.club() and user_id = t.id(1)$$, 'one_owner');
select t.me(1);
select t.refused($$select public.archive_club(t.club())$$, 'owner can do that');

-- ---------------- closing, and an owner who goes ------------------------
select t.me(2);
select public.archive_club(t.club());
select t.ok(public.club_home(current_setting('t.slug')) is null, 'closed to its owner too');
select t.me(1);
select t.refused($$select public.restore_club(t.club())$$, 'nothing here');
select t.me(2);
select t.eq(jsonb_array_length(public.my_clubs() -> 'closed'), 1, 'the owner can see it to reopen');
select public.restore_club(t.club());
select t.eq(public.club_home(current_setting('t.slug')) ->> 'role', 'owner', 'open again');
select t.eq((select string_agg(distinct state, ',') from public.club_invites_list(t.club())), 'revoked', 'its old links stay off');
select public.offer_club(t.club(), t.id(1));
select public.delete_own_account();
reset role;
select t.eq((select status from public.clubs where id = t.club()), 'archived', 'an owner''s account goes: the club closes');
select t.eq((select count(*)::int from public.club_people where club_id = t.club() and role = 'owner'), 0, 'nobody is made owner for it');
select t.eq((select count(*)::int from public.club_offers), 0, 'and no offer is left');
select t.me(1);
select t.ok(public.club_home(current_setting('t.slug')) is null, 'nobody can open it');
select t.refused($$select public.answer_club_offer(t.club(), true)$$, 'nothing here');
-- The other club never noticed.
select t.me(21);
select t.eq(public.club_home(current_setting('t.other_slug')) ->> 'role', 'owner', 'the other club is as it was');
reset role;
select t.ok((select count(*) from public.club_log where action in ('person_approved', 'person_removed', 'owner_changed', 'invite_made')) >= 4, 'admin actions are logged');
select t.ok(not exists (select 1 from information_schema.columns where table_name = 'club_log' and column_name ~ 'note|email|secret|detail|data'), 'with no room for anything private');

-- ---------------- limits --------------------------------------------------
update apex_private.rate_limits set max_count = 3 where action = 'club_ask';
delete from apex_private.rate_events;
select t.me(18);
select public.ask_to_join('a'), public.ask_to_join('b'), public.ask_to_join('c');
select t.refused($$select public.ask_to_join('d')$$, 'rate_limited:club_ask');

-- ---------------- casual groups are as they were --------------------------
-- A group's code joins that group at once and nothing else, whatever clubs do.
reset role;
insert into public.groups (id, name, owner_id, code, time_zone) values ('eeeeeeee-0000-4000-8000-000000000003', 'Casual', t.id(8), 'CASUAL', 'UTC') on conflict do nothing;
insert into public.group_members (group_id, user_id) values ('eeeeeeee-0000-4000-8000-000000000003', t.id(8)) on conflict do nothing;
create temp table before as select count(*) as n from public.club_people; grant select on before to authenticated;
update apex_private.features set enabled = false;
select t.me(9);
select t.eq(public.join_group('casual'), 'eeeeeeee-0000-4000-8000-000000000003'::uuid, 'a casual code still works with clubs off');
select t.ok(public.join_group('NOTONE') is null, 'and a wrong one still finds nothing');
reset role;
update apex_private.features set enabled = true;
select t.eq((select count(*) from public.club_people), (select n from before), 'nobody joined a club by it');
select t.eq((select count(*)::int from public.group_members where group_id = 'eeeeeeee-0000-4000-8000-000000000003'), 2, 'two in the group');
