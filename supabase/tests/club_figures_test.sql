-- A leader's corrections can't be used to work out what one member said.
\i club_kit.sql
select t.join(t.club(), 3, 'leader');
select t.join(t.club(), n) from generate_series(4, 20) n;
create temp table said (k text primary key, id uuid);
grant all on said to public;
create function t.k(x text) returns uuid language sql stable as $$ select id from said where k = x $$;
create function t.week() returns void language plpgsql security definer as $$ begin
  update public.club_hikes set closed_at = closed_at - interval '8 days', corrected_at = corrected_at - interval '8 days', hike_on = hike_on - 8;
  update public.club_answers set answered_at = answered_at - interval '8 days';
  update public.club_figures set made_at = made_at - interval '8 days', looked_at = looked_at - interval '8 days'; end $$;
create function t.say(who integer, h text, what jsonb) returns void language plpgsql as $$
begin perform t.me(who); perform public.answer_club_hike(t.k(h), null, what); end $$;
create function t.ran(k text, r text, people integer[], what jsonb) returns void language plpgsql as $$
declare x jsonb; begin
  perform t.me(3);
  x := public.save_club_hike(t.club(), jsonb_build_object('route_id', t.k(r), 'hike_on', current_date - 1, 'title', k));
  insert into said values (k, (x ->> 'id')::uuid);
  perform public.publish_club_hike(t.k(k), 1); perform public.close_club_hike(t.k(k), 2, '{"as_planned": true}');
  perform t.say(p, k, what) from unnest(people) p;
end $$;
-- The leader corrects an outing: its distance, its route and how many days back it was.
create function t.fix(h text, far numeric, r text, back integer default 1) returns void language plpgsql as $$
begin perform t.me(3); perform public.close_club_hike(t.k(h), (public.club_hike(t.k(h)) ->> 'version')::integer,
  jsonb_build_object('distance_m', far, 'gain_m', 100, 'route_id', t.k(r), 'hike_on', current_date - back, 'correction', 'Checked again')); end $$;
create function t.took(h text) returns jsonb language sql as $$ select public.club_hike(t.k(h)) -> 'took' $$;
create function t.again(r text) returns jsonb language sql as $$ select nullif(public.club_route(t.k(r)) -> 'again', 'null') $$;
create function t.turn(how text) returns void language plpgsql as $$ declare n integer; begin
  foreach n in array array[4, 5, 6] loop perform t.me(n);
    perform public.answer_club_hike(t.k('turn'), (public.club_hike(t.k('turn')) #>> '{answer,version}')::integer, jsonb_build_object('attended', 'full', 'felt', how)); end loop; end $$;
select t.me(3);
insert into said select x, public.save_club_route(t.club(), jsonb_build_object('name', 'Route ' || x, 'area', 'Kettle Park', 'distance_m', 5000, 'gain_m', 100, 'status', 'shared'))
  from unnest(array['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8']) x;

-- ---------------- a distance changed, big and small ----------------------
select t.ran('far', 'r1', array[4, 5, 6, 7, 8], '{"attended": "full", "again": "yes", "felt": "right"}');
reset role; select t.week(); select t.me(4);
select t.eq(t.took('far'), '{"full": 5, "part": 0, "people": 5, "participant_m": 25000.00}', 'five people');
select t.say(9, 'far', '{"attended": "full", "again": "no", "felt": "harder"}');
select t.fix('far', 5010, 'r1');
reset role; select t.week(); select t.me(4);
select t.eq(t.took('far'), '{"full": 5, "part": 0, "people": 5, "participant_m": 25050.00}', 'a small change: the new distance, the same five');
select t.fix('far', 6000, 'r1');
select t.ok(t.took('far') = 'null', 'a big one takes it down');
reset role; select t.week(); select t.me(4);
select t.eq(t.took('far'), '{"full": 5, "part": 0, "people": 5, "participant_m": 30000.00}', 'and it comes back without the sixth');
select t.eq(t.again('r1'), '{"n": 5, "most": "yes"}', 'nor in what people would repeat');
-- Someone in it takes theirs back: a correction doesn't put it up again.
select t.me(5); select public.withdraw_answer(t.k('far'));
select t.fix('far', 7000, 'r1');
reset role; select t.week(); select t.me(4);
select t.ok(t.took('far') = 'null' and t.again('r1') is null, 'stays down');
reset role;
select t.eq((select count(*)::int from public.club_figure_people where user_id = t.id(5) and said <> ''), 0, 'what they said is gone');

-- ---------------- part-way miles -----------------------------------------
select t.ran('part', 'r2', array[4, 5, 6], '{"attended": "full"}');
select t.say(7, 'part', '{"attended": "partial", "partial_m": 1000}'), t.say(8, 'part', '{"attended": "partial", "partial_m": 2000}'), t.say(9, 'part', '{"attended": "partial", "partial_m": 3000}');
-- Shortened first, so only one of the three would still fit.
select t.fix('part', 1500, 'r2');
reset role; select t.week(); select t.me(4);
select t.eq(t.took('part'), '{"full": 3, "part": 3, "people": 6}', 'no total that is really one person''s');
select t.ran('some', 'r2', array[4, 5, 6], '{"attended": "full"}');
select t.say(7, 'some', '{"attended": "partial", "partial_m": 1000}'), t.say(8, 'some', '{"attended": "partial"}'), t.say(9, 'some', '{"attended": "partial"}');
reset role; select t.week(); select t.me(4);
select t.eq(t.took('some'), '{"full": 3, "part": 3, "people": 6}', 'nor when only one gave a distance');
select t.ran('sum', 'r2', array[4, 5, 6], '{"attended": "full"}');
select t.say(7, 'sum', '{"attended": "partial", "partial_m": 1000}'), t.say(8, 'sum', '{"attended": "partial", "partial_m": 2000}'), t.say(9, 'sum', '{"attended": "partial", "partial_m": 3000}');
reset role; select t.week(); select t.me(4);
select t.eq((t.took('sum') ->> 'participant_m')::numeric, 21000::numeric, 'three who did are added up');
select t.fix('sum', 2500, 'r2');
reset role; select t.week(); select t.me(4);
select t.eq((t.took('sum') ->> 'participant_m')::numeric, 13500::numeric, 'shortening it takes nobody''s miles out');

-- ---------------- moved to a fresh route ---------------------------------
select t.ran('move', 'r3', array[4, 5, 6, 7, 8], '{"attended": "full", "again": "yes"}');
reset role; select t.week(); select t.me(4);
select t.eq(t.again('r3'), '{"n": 5, "most": "yes"}', 'five on the first route');
select t.say(9, 'move', '{"attended": "full", "again": "no"}');
select t.fix('move', 5000, 'r4');
reset role; select t.week(); select t.me(4);
select t.ok(t.again('r4') is null and t.again('r3') is null, 'six on a fresh route would give the sixth away');
select t.fix('move', 5000, 'r3');
reset role; select t.week(); select t.me(4);
select t.ok(t.again('r4') is null and t.again('r3') is null, 'moving it back doesn''t either');
-- Nothing was out yet: a wrong route is simply put right.
select t.ran('wrong', 'r5', array[4, 5, 6, 7, 8], '{"attended": "full", "again": "yes"}');
select t.fix('wrong', 5000, 'r6');
reset role; select t.week(); select t.me(4);
select t.eq(t.again('r6'), '{"n": 5, "most": "yes"}', 'put right in time, it counts');

-- ---------------- the day moved, to change whose answer is latest --------
select t.ran('first', 'r7', array[4, 5, 6, 7, 8], '{"attended": "full", "again": "yes"}');
reset role; select t.week();
select t.ran('second', 'r7', array[4, 5, 6], '{"attended": "full", "again": "no"}');
reset role; select t.week(); select t.me(4);
select t.eq(t.again('r7'), '{"n": 5, "most": "no"}', 'the later outing''s answers count');
select t.say(9, 'second', '{"attended": "full", "again": "no"}');
select t.fix('first', 5000, 'r7', 0);
reset role; select t.week(); select t.me(4);
select t.eq(t.again('r7'), '{"n": 5, "most": "no"}', 'a new date changes nobody''s latest answer');

-- ---------------- back and forth -----------------------------------------
-- Three people change their answers and change them back, with a fourth's new one in between.
select t.ran('turn', 'r8', array[4, 5, 6, 7, 8, 9], '{"attended": "full", "felt": "right"}');
reset role; select t.week(); select t.me(4);
select t.eq(public.club_hike(t.k('turn')) -> 'felt', '{"n": 6, "most": "right"}', 'six agree');
select t.turn('harder');
reset role; select t.week(); select t.me(4);
select t.eq((public.club_hike(t.k('turn')) #>> '{felt,counts,harder}')::int, 3, 'three changed');
select t.say(10, 'turn', '{"attended": "full", "felt": "easier"}');
select t.turn('right');
reset role; select t.week(); select t.me(4);
select t.eq((public.club_hike(t.k('turn')) #>> '{felt,n}')::int, 6, 'one person away from an earlier week: not shown');
