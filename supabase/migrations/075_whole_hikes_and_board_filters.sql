-- 075: every trail's numbers as a whole hike, and ranked lists by difficulty.
--
-- lib/trailPlan.ts works out what a trail is as a hike: the catalog's one-way
-- lines there and back, loops once, parks not at all. Filtering a list by
-- difficulty on the server needs the same answer, so this is that file in SQL.
-- lib/fixtures/whole-hikes.json is run through both; change them together.
--
-- Difficulty is the Park Service's Shenandoah formula on distance and climb. It
-- is not trail_rankings.difficulty, which is how hard it felt to one hiker.
--
-- The boards here are new functions. The old ones (028) keep their shape and
-- their 20 rows for installed versions of the app.
--
-- group_summary changes: its favorite needed two people where Top trails needs
-- three besides you, and skipped the block and private-trail checks. It now
-- reads the same board.
--
-- Safe to run more than once. Needs 028 and 040. To take it out: drop the
-- functions below and run group_summary from 012 again.

-- 0 Easiest, 1 Moderate, 2 Moderately strenuous, 3 Strenuous, 4 Very strenuous.
-- The same steps in the same order as difficultyRating, so a hike right on a
-- line falls on the same side.
create or replace function apex_private.effort_level(distance_m double precision, gain_m double precision)
returns integer
language sql immutable set search_path = ''
as $$
  select case when distance_m is null or gain_m is null or distance_m <= 0 or gain_m < 0 then null
    else (select case when s < 50 then 0 when s < 100 then 1 when s < 150 then 2 when s < 200 then 3 else 4 end
      from (select sqrt(gain_m * 3.28084::float8 * 2 * ((distance_m / 1000) / 1.609344::float8)) as s) x) end
$$;

-- planTrail in its default mode. No row when the numbers can't be trusted.
create or replace function apex_private.whole_hike(t uuid)
returns table (distance_m double precision, gain_m double precision, shape text)
language plpgsql stable security definer set search_path = public, extensions
as $$
declare
  x record;
  named_loop boolean;
  rise double precision;
  gap double precision;
  closes boolean;
  up double precision;
begin
  select r.source, coalesce(r.osm_ref, '') as osm, r.shape, r.name, r.distance_km::float8 as km, r.elevation_gain_m::float8 as gain,
    case when jsonb_array_length(r.elevation_profile) >= 2 then (r.elevation_profile -> 0 ->> 'elevation_m')::float8 end as first_m,
    case when jsonb_array_length(r.elevation_profile) >= 2 then (r.elevation_profile -> -1 ->> 'elevation_m')::float8 end as last_m,
    st_startpoint(r.path::geometry) as a, st_endpoint(r.path::geometry) as b
  into x from public.trails r where r.id = t;
  if not found or x.km is null or x.km <= 0 then return; end if;
  if x.source = 'user' then return query select x.km * 1000, x.gain, x.shape; return; end if;
  if x.osm like 'park/%' then return; end if;
  if x.shape in ('loop', 'out-and-back') then return query select x.km * 1000, x.gain, x.shape; return; end if;

  named_loop := x.name ~* '\mloop\M';
  rise := x.last_m - x.first_m;
  gap := 6371000 * radians(1) * sqrt(power(st_y(x.b) - st_y(x.a), 2) + power((st_x(x.b) - st_x(x.a)) * cos(radians(st_y(x.a))), 2));
  closes := coalesce(gap < x.km * 1000 * (case when named_loop then 0.2 else 0.1 end) and abs(rise) <= greatest(15, 0.25 * coalesce(x.gain, 0)), false);
  if x.osm <> '' and closes then return query select x.km * 1000, x.gain, 'loop'::text; return; end if;
  -- Called a loop, but the line leaves part of it out; or not known to be a whole line.
  if (x.shape is null and named_loop and not closes) or x.osm = '' then return; end if;

  up := case when x.gain is not null then greatest(x.gain, coalesce(rise, 0)) end;
  -- Past 15 miles one way, there and back is more than a day hike.
  if x.km > 15 * 1.609344::float8 then return query select x.km * 1000, up, 'point-to-point'::text; return; end if;
  return query select x.km * 2000, case when up is not null and rise is not null then up + greatest(0, up - rise) end, 'out-and-back'::text;
end;
$$;

-- ---------------------------------------------------------------------------
-- A circle's trails by average score, by difficulty and length.
-- Who counts and which trails may show are decided first, then the average, then
-- the filters, then places and pages: a moderate trail that is 21st of all is
-- 1st of the moderate ones.
-- ---------------------------------------------------------------------------
create or replace function apex_private.trail_board_by(people uuid[], min_others integer, min_all integer, p jsonb)
returns table (trail_id uuid, trail_name text, region text, avg_score numeric, rankers integer, place integer,
  distance_m double precision, gain_m double precision, level integer, total integer)
language sql stable security definer set search_path = ''
as $$
  with ranked as materialized (
    select r.trail_id, round(avg(r.score), 2) as avg_score, count(*)::integer as rankers
    from public.trail_rankings r
    where r.user_id = any (people) and r.hike_type = 'hike'
      and (r.user_id = auth.uid() or not apex_private.blocked_between(auth.uid(), r.user_id))
    group by r.trail_id
    having count(*) filter (where r.user_id <> auth.uid()) >= min_others and count(*) >= min_all
  ), sized as (
    select t.id, t.name, t.region, k.avg_score, k.rankers, w.distance_m, w.gain_m, apex_private.effort_level(w.distance_m, w.gain_m) as level
    from ranked k join public.trails t on t.id = k.trail_id
    left join lateral apex_private.whole_hike(t.id) w on true
    where public.can_read_trail(t.id)
  ), kept as (
    select * from sized s
    where (jsonb_typeof(p -> 'levels') is distinct from 'array' or jsonb_array_length(p -> 'levels') = 0
        or coalesce(s.level::text, 'none') in (select jsonb_array_elements_text(p -> 'levels')))
      and ((p ->> 'min_m')::float8 is null or s.distance_m >= (p ->> 'min_m')::float8)
      and ((p ->> 'max_m')::float8 is null or s.distance_m <= (p ->> 'max_m')::float8)
  )
  select k.id, k.name, k.region, k.avg_score, k.rankers,
    (row_number() over (order by k.avg_score desc nulls last, k.rankers desc, k.name, k.id))::integer,
    k.distance_m, k.gain_m, k.level, (count(*) over ())::integer
  from kept k
  order by 6
  limit least(greatest(coalesce((p ->> 'limit')::integer, 20), 1), 50) offset greatest(coalesce((p ->> 'offset')::integer, 0), 0)
$$;

-- p: {"levels": ["0" … "4", "none"], "min_m", "max_m", "limit", "offset"}. All optional.
create or replace function public.friends_trail_board_by(p jsonb default '{}')
returns table (trail_id uuid, trail_name text, region text, avg_score numeric, rankers integer, place integer,
  distance_m double precision, gain_m double precision, level integer, total integer)
language sql stable security definer set search_path = ''
as $$
  select * from apex_private.trail_board_by(array(select apex_private.my_people()), 1, 2, coalesce(p, '{}')) b where auth.uid() is not null
$$;

create or replace function public.group_trail_board_by(g uuid, p jsonb default '{}')
returns table (trail_id uuid, trail_name text, region text, avg_score numeric, rankers integer, place integer,
  distance_m double precision, gain_m double precision, level integer, total integer)
language sql stable security definer set search_path = ''
as $$
  select * from apex_private.trail_board_by(array(select m.user_id from public.group_members m where m.group_id = g), 3, 3, coalesce(p, '{}')) b
  where public.is_group_member(g)
$$;

-- Your own list, the same way. Places come from your whole list's order
-- (score, then position, then trail); filters pick from it and place again.
-- Where a trail's own numbers can't be trusted, your latest hike there stands in,
-- as in lib/trailPlan.ts trailNumbers.
create or replace function public.my_trail_board_by(p jsonb default '{}')
returns table (trail_id uuid, trail_name text, region text, score numeric, bucket text, place integer, overall integer,
  distance_m double precision, gain_m double precision, level integer, own boolean, total integer)
language sql stable security definer set search_path = public, extensions
as $$
  with list as materialized (
    select r.trail_id, r.score, r.bucket, row_number() over (order by r.score desc, r.position collate "C", r.trail_id)::integer as overall
    from public.trail_rankings r where r.user_id = auth.uid() and r.hike_type = 'hike'
  ), sized as (
    select l.*, t.name, t.region, w.distance_m is null as own, coalesce(w.distance_m, h.m) as distance_m, case when w.distance_m is null then h.gain else w.gain_m end as gain_m
    from list l join public.trails t on t.id = l.trail_id
    left join lateral apex_private.whole_hike(t.id) w on true
    left join lateral (select coalesce(nullif(x.distance_km, 0)::float8 * 1000, st_length(x.recorded_path)) as m, x.elevation_gain_m::float8 as gain
      from public.hike_logs x where x.user_id = auth.uid() and x.trail_id = l.trail_id order by x.created_at desc limit 1) h on true
  ), kept as (
    select s.*, apex_private.effort_level(s.distance_m, s.gain_m) as level from sized s
  ), fit as (
    select * from kept s
    where (jsonb_typeof(p -> 'levels') is distinct from 'array' or jsonb_array_length(p -> 'levels') = 0 or coalesce(s.level::text, 'none') in (select jsonb_array_elements_text(p -> 'levels')))
      and ((p ->> 'min_m')::float8 is null or s.distance_m >= (p ->> 'min_m')::float8) and ((p ->> 'max_m')::float8 is null or s.distance_m <= (p ->> 'max_m')::float8)
  )
  select f.trail_id, f.name, f.region, f.score, f.bucket, (row_number() over (order by f.overall))::integer, f.overall, f.distance_m, f.gain_m, f.level, f.own, (count(*) over ())::integer
  from fit f order by f.overall limit least(greatest(coalesce((p ->> 'limit')::integer, 50), 1), 200) offset greatest(coalesce((p ->> 'offset')::integer, 0), 0)
$$;

-- One catalog trail as a hike, to start a club route from.
create or replace function public.trail_as_hike(p_trail uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', t.id, 'name', t.name, 'region', t.region, 'distance_m', w.distance_m, 'gain_m', w.gain_m, 'shape', w.shape, 'level', apex_private.effort_level(w.distance_m, w.gain_m))
  from public.trails t left join lateral apex_private.whole_hike(t.id) w on true where t.id = p_trail and t.source = 'catalog' and auth.uid() is not null
$$;

create or replace function public.group_summary(g uuid, period text DEFAULT 'week'::text)
 RETURNS TABLE(total_gain_m integer, total_hikes integer, total_km numeric, top_climber text, top_climber_gain_m integer, longest_day_name text, longest_day_km numeric, favorite_trail_id uuid, favorite_trail_name text, favorite_rankers integer, taste_match_name text, taste_match_percent integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with gr as (
    select * from public.groups where id = g and public.is_group_member(g)
  ),
  hikes as (
    select h.* from gr, public.group_hikes(gr.id, public.period_start(gr.time_zone, period), 'infinity') h
  ),
  climbers as (
    select h.user_id, sum(h.gain_m)::integer as gain from hikes h group by h.user_id
  ),
  top as (
    select pr.display_name, c.gain
    from climbers c join public.profiles pr on pr.id = c.user_id
    where c.gain > 0
    order by c.gain desc, pr.display_name
    limit 1
  ),
  days as (
    select h.user_id, sum(h.km) as km
    from hikes h, gr
    group by h.user_id, (h.hiked_at at time zone gr.time_zone)::date
  ),
  longest as (
    select pr.display_name, d.km
    from days d join public.profiles pr on pr.id = d.user_id
    where d.km > 0
    order by d.km desc, pr.display_name
    limit 1
  ),
  -- The same rule as the group's Top trails (028): hikes only, three people
  -- besides you, nobody you've blocked or who blocked you, and a trail you can open.
  favorite as (
    select b.trail_id, b.trail_name as name, b.rankers
    from public.group_trail_board(g) b
    where exists (select 1 from gr) and b.place = 1
  ),
  mine as (
    select r.trail_id, r.hike_type, r.score from public.trail_rankings r
    where r.user_id = auth.uid() and r.score is not null and exists (select 1 from gr)
  ),
  shared as (
    select r.user_id, r.trail_id, r.hike_type, r.score as theirs, mine.score as mine
    from public.trail_rankings r
    join public.group_members m on m.user_id = r.user_id and m.group_id = g
    join mine on mine.trail_id = r.trail_id and mine.hike_type = r.hike_type
    where r.user_id <> auth.uid() and r.score is not null
  ),
  pairs as (
    select a.user_id,
      sum(case when sign(a.mine - b.mine) = sign(a.theirs - b.theirs) then 1 else 0 end) as agree,
      count(*) as total,
      (select count(*) from shared s where s.user_id = a.user_id) as shared_count
    from shared a
    join shared b
      on b.user_id = a.user_id
     and (a.trail_id, a.hike_type) < (b.trail_id, b.hike_type)
    where a.mine <> b.mine and a.theirs <> b.theirs
    group by a.user_id
  ),
  taste as (
    select pr.display_name, round(100.0 * p.agree / p.total)::integer as pct
    from pairs p join public.profiles pr on pr.id = p.user_id
    where p.shared_count >= 3 and p.total > 0
    order by p.agree::numeric / p.total desc, p.total desc, pr.display_name
    limit 1
  )
  select
    coalesce((select sum(gain_m) from hikes), 0)::integer,
    (select count(*) from hikes)::integer,
    coalesce((select sum(km) from hikes), 0),
    (select display_name from top),
    (select gain from top),
    (select display_name from longest),
    (select km from longest),
    (select trail_id from favorite),
    (select name from favorite),
    (select rankers from favorite),
    (select display_name from taste),
    (select pct from taste)
  from gr;
$function$;
revoke all on function public.group_summary(uuid, text) from public, anon;
grant execute on function public.group_summary(uuid, text) to authenticated;

select apex_private.close_functions(array['effort_level', 'whole_hike', 'trail_board_by', 'friends_trail_board_by', 'group_trail_board_by', 'my_trail_board_by', 'trail_as_hike']);
