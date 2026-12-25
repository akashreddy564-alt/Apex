-- Roads out of the trail lists, and close hikes next to the far ones.
--
-- Every catalog trail was compared with OpenStreetMap's roads
-- (scripts/catalog/road_audit). `trail_audit` holds what came out:
--   road      a road, a sidewalk or a bike path along a road. Never listed.
--   roadside  a real path, but beside a road for much of it. Listed last.
-- Nothing is deleted: a hike logged on one keeps its trail, and a link to it
-- still opens. 064 fills the table; until then these functions list what they
-- did before. Same arguments and columns, so every live version keeps working.
-- Safe to run again.
create table if not exists apex_private.trail_audit (
  trail_id uuid primary key references public.trails (id) on delete cascade,
  verdict text not null check (verdict in ('road', 'roadside'))
);
alter table apex_private.trail_audit enable row level security;
revoke all on apex_private.trail_audit from public, anon, authenticated;

create or replace function apex_private.trails_around(
  here geography, radius_m integer, in_state text, known boolean,
  feature text, effort text, shape text, lim integer,
  in_area geography default null
)
returns table (
  id uuid, name text, region text, tag text, well_known boolean,
  lon double precision, lat double precision, away_m double precision
)
language plpgsql
stable
set search_path = public, extensions
set plan_cache_mode = force_custom_plan
set jit = off
set enable_seqscan = off
as $$
declare
  want_state text := nullif(upper(btrim($3)), '');
  radius integer := least(greatest(coalesce($2, 64374), 1), 96561);
  -- Well known, or a whole state: best first. Anything else: nearest first.
  by_score boolean := $4 is true or $1 is null or $9 is not null;
  -- Among those, 10 miles further away costs 1 point.
  point_m constant double precision := 16093.44;
begin
  if $1 is null and want_state is null then return; end if;
  return query
  select x.id, x.name, x.region, x.tag, x.well_known, st_x(x.start), st_y(x.start), x.away
  from (
    select t.id, t.name, t.region,
      -- The feature asked for, when one was.
      coalesce($5, s.tag) as tag,
      coalesce(s.well_known, false) as well_known,
      coalesce(t.trailhead::geometry, st_startpoint(t.path::geometry)) as start,
      st_distance(coalesce(t.trailhead, t.path), $1) as away,
      coalesce(s.base_score, 0) as score,
      coalesce(s.clutter, false) as clutter,
      coalesce(t.distance_km < 1, false) as short
    from public.trails t
    -- The area's trails first, then the score of each. As a plain join, a filter
    -- made Postgres start from every waterfall trail in the country. "offset 0"
    -- keeps this apart.
    left join lateral (select * from apex_private.trail_search r where r.trail_id = t.id offset 0) s on true
    where t.source = 'catalog'
      and not apex_private.not_open(t.name)
      and not exists (select 1 from apex_private.trail_audit a where a.trail_id = t.id and a.verdict = 'road' offset 0)
      -- Inside a park's boundary (053), or within the radius of the place.
      and (($9 is not null and t.trailhead is not null and st_intersects(t.trailhead, $9))
        or ($9 is null and ($1 is null
          or (t.trailhead is not null and st_dwithin(t.trailhead, $1, radius))
          or (t.trailhead is null and st_dwithin(t.path, $1, radius)))))
      -- What the index on state can answer by itself.
      and (want_state is null or t.state = want_state or t.state is null)
      and (want_state is null
        or t.state = want_state
        or (t.state is null and coalesce(s.state, apex_private.state_from_region(t.region, coalesce(t.trailhead, t.path))) = want_state))
      and ($4 is null or ($4 and s.well_known) or (not $4 and s.well_known is not true))
      and ($5 is null or ($5 = 'waterfall' and s.is_waterfall) or ($5 = 'summit' and s.is_summit) or ($5 = 'lake' and s.is_lake))
      and ($6 is null or s.effort = $6)
      and ($7 is null or t.shape = $7)
  ) x
  order by
    -- Nearest first, but short trails after the rest, and clutter after everything.
    case when not by_score then x.clutter end,
    case when not by_score then x.short end,
    case when not by_score then x.away end,
    -- A climbing route can score high, so a whole state needs this too.
    x.well_known desc,
    x.score - coalesce(x.away, 0) / point_m desc,
    x.name, x.id
  limit least(greatest(coalesce($8, 30), 1), 50);
  -- Before its trails are scored, an area can't say it has no waterfalls.
  if not found and ($5 is not null or $6 is not null) and (
    select not bool_or(exists (select 1 from apex_private.trail_search s where s.trail_id = t.id))
    from public.trails t
    where t.source = 'catalog'
      and ($1 is null
        or (t.trailhead is not null and st_dwithin(t.trailhead, $1, radius))
        or (t.trailhead is null and st_dwithin(t.path, $1, radius)))
      and (want_state is null or t.state = want_state)
  ) then
    raise exception 'trails here are not scored yet' using errcode = 'object_not_in_prerequisite_state';
  end if;
end;
$$;

create or replace function apex_private.trails_sized(
  here geography, radius_m integer, in_state text, known boolean,
  feature text, effort text, shape text, lim integer, in_area geography,
  min_km real, max_km real, min_gain integer, max_gain integer,
  min_minutes integer, max_minutes integer, sort text
)
returns table (
  id uuid, name text, region text, tag text, well_known boolean,
  lon double precision, lat double precision, away_m double precision,
  hike_km real, gain_m integer, minutes integer
)
language plpgsql
stable
set search_path = public, extensions
set plan_cache_mode = force_custom_plan
set jit = off
set enable_seqscan = off
as $$
declare
  want_state text := nullif(upper(btrim(in_state)), '');
  radius integer := least(greatest(coalesce(radius_m, 64374), 1), 96561);
  want_sort text := case when sort in ('closest', 'shortest', 'longest', 'climb') then sort end;
  -- Well known, or a whole state: best first. Anything else: nearest first.
  by_score boolean := known is true or here is null or in_area is not null;
  -- Among those, 10 miles further away costs 1 point.
  point_m constant double precision := 16093.44;
begin
  if here is null and want_state is null then return; end if;
  if want_sort = 'closest' and here is null then want_sort := null; end if;
  return query
  select x.id, x.name, x.region, x.tag, x.well_known, st_x(x.start), st_y(x.start), x.away,
    x.km::real, x.gain, round(x.km * 12 + coalesce(x.gain, 0) * 0.1)::integer
  from (
    select t.id, t.name, t.region,
      coalesce(trails_sized.feature, s.tag) as tag,
      coalesce(s.well_known, false) as well_known,
      coalesce(t.trailhead::geometry, st_startpoint(t.path::geometry)) as start,
      st_distance(coalesce(t.trailhead, t.path), here) as away,
      coalesce(s.base_score, 0) as score,
      coalesce(s.clutter, false) as clutter,
      coalesce(t.distance_km < 1, false) as short,
      -- There and back for a trail of unknown shape.
      (case when t.shape is null then t.distance_km * 2 else t.distance_km end)::double precision as km,
      t.elevation_gain_m as gain
    from public.trails t
    -- The area's trails first, then the score of each ("offset 0", as in 050).
    left join lateral (select * from apex_private.trail_search r where r.trail_id = t.id offset 0) s on true
    where t.source = 'catalog'
      and not apex_private.not_open(t.name)
      and not exists (select 1 from apex_private.trail_audit a where a.trail_id = t.id and a.verdict = 'road' offset 0)
      and ((in_area is not null and t.trailhead is not null and st_intersects(t.trailhead, in_area))
        or (in_area is null and (here is null
          or (t.trailhead is not null and st_dwithin(t.trailhead, here, radius))
          or (t.trailhead is null and st_dwithin(t.path, here, radius)))))
      and (want_state is null or t.state = want_state or t.state is null)
      and (want_state is null
        or t.state = want_state
        or (t.state is null and coalesce(s.state, apex_private.state_from_region(t.region, coalesce(t.trailhead, t.path))) = want_state))
      and (known is null or (known and s.well_known) or (not known and s.well_known is not true))
      and (trails_sized.feature is null
        or (trails_sized.feature = 'waterfall' and s.is_waterfall)
        or (trails_sized.feature = 'summit' and s.is_summit)
        or (trails_sized.feature = 'lake' and s.is_lake))
      and (trails_sized.effort is null
        or (trails_sized.effort = 'moderate' and s.trail_id is not null and s.effort is null)
        or s.effort = trails_sized.effort)
      and (trails_sized.shape is null or t.shape = trails_sized.shape)
  ) x
  where (min_km is null or x.km >= min_km)
    and (max_km is null or x.km <= max_km)
    and (min_gain is null or x.gain >= min_gain)
    and (max_gain is null or x.gain <= max_gain)
    and (min_minutes is null or x.km * 12 + coalesce(x.gain, 0) * 0.1 >= min_minutes)
    and (max_minutes is null or x.km * 12 + coalesce(x.gain, 0) * 0.1 <= max_minutes)
  order by
    -- A sort the hiker asked for comes first; clutter still goes last.
    case when want_sort is not null then x.clutter end,
    case when want_sort = 'closest' then x.away end,
    case when want_sort = 'shortest' then x.km end,
    case when want_sort = 'longest' then x.km end desc,
    case when want_sort = 'climb' then x.gain end desc nulls last,
    -- Otherwise as 050: nearest first, short trails after the rest, clutter last.
    case when want_sort is null and not by_score then x.clutter end,
    case when want_sort is null and not by_score then x.short end,
    case when want_sort is null and not by_score then x.away end,
    x.well_known desc,
    x.score - coalesce(x.away, 0) / point_m desc,
    x.name, x.id
  limit least(greatest(coalesce(lim, 30), 1), 50);
  -- Before its trails are scored, an area can't say it has no waterfalls.
  if not found and (trails_sized.feature is not null or trails_sized.effort is not null) and (
    select not bool_or(exists (select 1 from apex_private.trail_search s where s.trail_id = t.id))
    from public.trails t
    where t.source = 'catalog'
      and (here is null
        or (t.trailhead is not null and st_dwithin(t.trailhead, here, radius))
        or (t.trailhead is null and st_dwithin(t.path, here, radius)))
      and (want_state is null or t.state = want_state)
  ) then
    raise exception 'trails here are not scored yet' using errcode = 'object_not_in_prerequisite_state';
  end if;
end;
$$;

create or replace function public.search_trails(
  q text,
  st text default null,
  near_lon double precision default null,
  near_lat double precision default null,
  feature text default null,
  effort text default null,
  shape text default null,
  lim integer default 30
)
returns table (
  id uuid, name text, region text, tag text, well_known boolean,
  lon double precision, lat double precision, away_m double precision
)
language plpgsql
stable
security definer
set search_path = public, extensions
set plan_cache_mode = force_custom_plan
set jit = off
set enable_seqscan = off
-- Sorting a few thousand names spills to disk with the default 2 MB.
set work_mem = '16MB'
as $$
declare
  term text := lower(left(btrim(coalesce($1, '')), 60));
  -- What LIKE treats as a wildcard is plain text here.
  pattern text := regexp_replace(term, '([\\%_])', '\\\1', 'g');
  -- Longest first, but a word most names have ("trail" is in two of three)
  -- goes last: the first word is the one the indexes narrow by.
  words text[] := array(
    select '%' || w || '%' from unnest(regexp_split_to_array(pattern, '[\s,]+')) w
    where w <> '' order by w in ('trail', 'trails', 'trailhead'), w in ('path', 'loop', 'hike'), length(w) desc
  );
  -- The same with "mt" and "mtn" spelled out, for the names. A region is
  -- compared as it is written, because its MT is Montana.
  full_term text := apex_private.spell_mount(term);
  full_pattern text := apex_private.spell_mount(pattern);
  full_words text[] := array(
    select '%' || w || '%' from unnest(regexp_split_to_array(full_pattern, '[\s,]+')) w
    where w <> '' order by w in ('trail', 'trails', 'trailhead'), w in ('path', 'loop', 'hike'), length(w) desc
  );
  -- Spelling out every name takes time, and only these words need it.
  mounts boolean := full_pattern ~ '\y(mount|mountain)\y';
  -- The longest word, however a name writes it. "mt" alone has too few letters
  -- for the index, so what follows it is added.
  longest text[] := case full_words[1]
    when '%mount%' then '{%mount%,%mt %,%mt.%}'
    when '%mountain%' then '{%mountain%,%mtn%}'
    else full_words[1:1] end;
  want_state text := nullif(upper(btrim($2)), '');
  here geography := case
    when near_lon between -180 and 180 and near_lat between -90 and 90
    then st_setsrid(st_makepoint(near_lon, near_lat), 4326)::geography end;
  want integer := least(greatest(coalesce(lim, 30), 1), 50);
  -- The same spellings, at the start of a name.
  starts text[] := array(select substr(p, 2) from unnest(apex_private.spellings(full_pattern)) p);
  -- How many names have the text, counting no further than common needs.
  found integer;
  -- Names that only resemble the text, for a typo. Common words ("lake trail")
  -- resemble most names, and sorting those takes seconds, so they are only
  -- looked for when the text itself is in fewer names than a page holds.
  fuzzy boolean;
  -- Three letters or "trail", in thousands of names: sorting them all takes
  -- over a second, so only names and towns that start with it are looked at.
  -- A longer word ("creek") is looked for anywhere: a nearby Bear Creek
  -- matters more than the time.
  common boolean;
begin
  if length(term) < 3 then return; end if;
  found := (
    select count(*) from (
      select 1 from public.trails t
      where t.source = 'catalog' and lower(t.name) like any (apex_private.spellings(full_pattern))
      limit 3000
    ) c
  );
  fuzzy := length(term) >= 4 and found < want;
  common := found >= 3000 and (length(term) <= 3 or term in ('trail', 'trails'));
  return query
  select x.id, x.name, x.region, x.tag, x.well_known, st_x(x.start), st_y(x.start), x.away
  from (
    select t.id, t.name, t.region,
      -- The feature asked for, when one was.
      coalesce($5, s.tag) as tag,
      coalesce(s.well_known, false) as well_known,
      coalesce(t.trailhead::geometry, st_startpoint(t.path::geometry)) as start,
      st_distance(coalesce(t.trailhead, t.path), here) as away,
      coalesce(s.base_score, 0) as score,
      case when mounts then apex_private.spell_mount(t.name) else lower(t.name) end as full_name
    from public.trails t
    left join apex_private.trail_search s on s.trail_id = t.id
    where t.source = 'catalog'
      and not exists (select 1 from apex_private.trail_audit a where a.trail_id = t.id and a.verdict = 'road' offset 0)
      and (
        -- One spelling at a time: a list would be looked up in the slower index.
        common and (lower(t.name) like starts[1] or lower(t.name) like starts[2] or lower(t.name) like starts[3]
          or lower(t.name) like any (starts[4:]) or lower(t.region) like pattern || '%')
        or not common and lower(t.name) like any (apex_private.spellings(full_pattern))
        or not common and lower(t.region) like '%' || pattern || '%'
        -- Every word, each in the name or the town. The longest one is checked
        -- by itself first because the indexes can answer that.
        or (
          not common
          and cardinality(words) > 1
          and (lower(t.name) like any (longest) or lower(t.region) like full_words[1])
          and (lower(t.name || ' ' || t.region) like all (words)
            or mounts and apex_private.spell_mount(t.name) || ' ' || lower(t.region) like all (full_words))
        )
        or (fuzzy and lower(t.name) % term)
        or (fuzzy and full_term <> term and lower(t.name) % full_term)
      )
      and (want_state is null
        or t.state = want_state
        or (t.state is null and coalesce(s.state, apex_private.state_from_region(t.region, coalesce(t.trailhead, t.path))) = want_state))
      and ($5 is null or ($5 = 'waterfall' and s.is_waterfall) or ($5 = 'summit' and s.is_summit) or ($5 = 'lake' and s.is_lake))
      and ($6 is null or s.effort = $6)
      and ($7 is null or t.shape = $7)
  ) t
  cross join lateral (
    select t.*, lower(t.name || ' ' || t.region) like all (words) or mounts and t.full_name || ' ' || lower(t.region) like all (full_words) as every_word
  ) x
  order by
    (x.full_name = full_term) desc,
    (x.full_name like full_pattern || '%') desc,
    (x.full_name like '%' || full_pattern || '%') desc,
    x.every_word desc,
    -- The rest only resemble the text (a typo): the closest spelling first, or
    -- a better-known trail that shares one word would bury the one meant.
    case when not x.every_word then similarity(x.full_name, full_term) end desc nulls last,
    x.score - coalesce(x.away, 0) / 96561 desc,
    x.name, x.id
  limit want;
end;
$$;

create or replace function public.search_catalog(
  q text,
  near_lon double precision default null,
  near_lat double precision default null,
  lim integer default 30
)
returns table(id uuid, name text, region text, distance_km numeric, elevation_gain_m integer, trailhead jsonb, away_m double precision)
language sql
stable
security definer
set search_path to 'public', 'extensions'
as $function$
  with input as (
    select
      lower(left(btrim(coalesce(q, '')), 60)) as term,
      array(
        select w from unnest(regexp_split_to_array(lower(left(btrim(coalesce(q, '')), 60)), '[\s,]+')) w
        where length(w) > 0
      ) as words,
      case
        when near_lon between -180 and 180 and near_lat between -90 and 90
        then st_setsrid(st_makepoint(near_lon, near_lat), 4326)::geography
      end as here,
      least(greatest(coalesce(lim, 30), 1), 50) as n
  )
  select
    t.id, t.name, t.region, t.distance_km, t.elevation_gain_m,
    case when t.trailhead is null then null else st_asgeojson(t.trailhead)::jsonb end,
    case when i.here is null or t.trailhead is null then null else st_distance(t.trailhead, i.here) end
  from public.trails t, input i
  where t.source = 'catalog'
    and not exists (select 1 from apex_private.trail_audit a where a.trail_id = t.id and a.verdict = 'road' offset 0)
    and length(i.term) >= 2
    and (
      lower(t.name) like '%' || i.term || '%'
      or lower(t.region) like '%' || i.term || '%'
      or (
        cardinality(i.words) > 1
        and lower(t.name || ' ' || coalesce(t.region, '')) like all (select '%' || w || '%' from unnest(i.words) w)
      )
      or (length(i.term) >= 4 and lower(t.name) % i.term)
    )
  order by
    (lower(t.name) = i.term) desc,
    (lower(t.name) like i.term || '%') desc,
    (lower(t.name) like '%' || i.term || '%') desc,
    (lower(t.name || ' ' || coalesce(t.region, '')) like all (select '%' || w || '%' from unnest(i.words) w)) desc,
    case when i.here is null or t.trailhead is null then null else st_distance(t.trailhead, i.here) end asc nulls last,
    similarity(lower(t.name), i.term) desc,
    t.name
  limit (select n from input);
$function$;

create or replace function public.catalog_near(
  lon double precision,
  lat double precision,
  radius_m integer default 600,
  lim integer default 20
)
returns setof public.trails_api
language sql
stable
security definer
set search_path to 'public', 'extensions'
as $$
  with here as (
    select
      st_setsrid(st_makepoint(lon, lat), 4326)::geography as g,
      least(greatest(coalesce(radius_m, 600), 50), 5000) as r
    where lon between -180 and 180 and lat between -90 and 90
  )
  select v.*
  from public.trails t
  cross join here
  join public.trails_api v on v.id = t.id
  where t.source = 'catalog'
    and not exists (select 1 from apex_private.trail_audit a where a.trail_id = t.id and a.verdict = 'road' offset 0)
    and (
      (t.path is not null and st_dwithin(t.path, here.g, here.r))
      or (t.path is null and st_dwithin(t.trailhead, here.g, here.r))
    )
  order by st_distance(coalesce(t.trailhead, t.path), here.g)
  limit least(greatest(coalesce(lim, 20), 1), 50);
$$;

create or replace function public.popular_near(
  lon double precision,
  lat double precision,
  radius_m integer default 40000,
  lim integer default 12
)
returns table(
  id uuid,
  name text,
  region text,
  distance_km numeric,
  elevation_gain_m integer,
  path jsonb,
  trailhead jsonb,
  hikers integer
)
language sql
stable
security definer
set search_path to 'public', 'extensions'
as $$
  with here as (
    select
      st_setsrid(st_makepoint(lon, lat), 4326)::geography as g,
      least(greatest(coalesce(radius_m, 40000), 1000), 80000) as r
    where lon between -180 and 180 and lat between -90 and 90
  ),
  near as (
    select t.id, st_distance(coalesce(t.trailhead, t.path), here.g) as away
    from public.trails t, here
    where t.source = 'catalog'
      and not exists (select 1 from apex_private.trail_audit a where a.trail_id = t.id and a.verdict = 'road' offset 0)
      and (
        (t.trailhead is not null and st_dwithin(t.trailhead, here.g, here.r))
        or (t.trailhead is null and st_dwithin(t.path, here.g, here.r))
      )
    order by away
    limit 400
  ),
  counted as (
    select n.id, n.away, (
      select count(distinct u.user_id)::integer
      from (
        select l.user_id from public.hike_logs l where l.trail_id = n.id
        union
        select r.user_id from public.trail_rankings r where r.trail_id = n.id
      ) u
    ) as hikers
    from near n
  )
  select v.id, v.name, v.region, v.distance_km, v.elevation_gain_m, v.path, v.trailhead,
    case when c.hikers >= 3 then c.hikers else 0 end as hikers
  from counted c
  join public.trails_api v on v.id = c.id
  order by (case when c.hikers >= 3 then c.hikers else 0 end) desc, c.away asc
  limit least(greatest(coalesce(lim, 12), 1), 30);
$$;

create or replace function apex_private.rebuild_trail_search(only_state text default null)
returns integer
language plpgsql
set search_path = public, extensions
as $$
declare
  scored integer;
begin
  -- Trails that are no longer in the catalog, or no longer in this state.
  delete from apex_private.trail_search s
  where (only_state is null or s.state = only_state)
    and not exists (
      select 1 from public.trails t
      where t.id = s.trail_id and t.source = 'catalog'
        and coalesce(t.state, apex_private.state_from_region(t.region, coalesce(t.trailhead, t.path))) is not distinct from s.state
    );

  insert into apex_private.trail_search as s
    (trail_id, state, base_score, well_known, clutter, is_summit, is_waterfall, is_lake, effort, tag)
  select
    t.id, t.in_state, b.base_score,
    -- The curated trails were picked by hand. Any other needs a real link to a
    -- place: climb, or something famous nearby, is never enough.
    case when exists (select 1 from apex_private.not_well_known n where n.trail_id = t.id) then false
      when t.curated then true
      when t.clutter or best.linked is not true or b.base_score < 2.5 then false
      else not apex_private.looks_like_climb(t.name, t.elevation_gain_m, t.distance_km, t.path, t.elevation_profile) end,
    t.clutter, flags.is_summit, flags.is_waterfall, flags.is_lake,
    -- The bands of lib/trailDifficulty.ts.
    case when t.effort < 50 then 'easier' when t.effort >= 150 then 'harder' end,
    -- What the place behind the score is, if the trail has that; else the first it has.
    case
      when best.kind = 'peak' and flags.is_summit then 'summit'
      when best.kind = 'lake' and flags.is_lake then 'lake'
      when flags.is_waterfall then 'waterfall'
      when flags.is_summit then 'summit'
      when flags.is_lake then 'lake'
    end
  from (
    select
      c.id, c.name, c.distance_km, c.elevation_gain_m, c.path, c.elevation_profile,
      c.state is null as curated,
      coalesce(c.state, apex_private.state_from_region(c.region, coalesce(c.trailhead, c.path))) as in_state,
      coalesce(c.path, c.trailhead) as line,
      c.name ~* '\y(greenway|bike|bikeway|cycleway|cycle ?(track|path)|street path|mall|beltline|connector|unofficial|academy|horse|boulevard)\y|(?<!hiking )route$'
        or exists (select 1 from apex_private.trail_audit a where a.trail_id = c.id and a.verdict = 'roadside') as clutter,
      sqrt(c.elevation_gain_m * 3.28084 * 2 * (c.distance_km / 1.609344)) as effort
    from public.trails c
    where c.source = 'catalog'
      and (only_state is null or c.state = only_state or c.state is null)
  ) t
  -- The place within 3 km that adds the most, and whether any of them is linked:
  -- it shares the trail's name, or the trail passes it.
  left join lateral (
    select near.kind, bool_or(near.alike >= 0.5 or near.metres <= 150) over () as linked,
      ln(near.languages + 1) * case
        when near.alike >= 0.5 then 2
        when near.metres <= 150 then 1.5
        when near.metres <= 800 then 0.7
        else 0.25 end as fame
    from (
      select p.qid, p.kind, p.languages,
        similarity(lower(t.name), lower(p.name)) as alike,
        st_distance(p.point, t.line) as metres
      from apex_private.notable_places p
      where st_dwithin(p.point, t.line, 3000)
    ) near
    order by fame desc, near.metres, near.qid
    limit 1
  ) best on true
  cross join lateral (
    select (
      coalesce(best.fame, 0) + least(coalesce(t.elevation_gain_m, 0), 600) / 400.0
      - (case when t.clutter then 1 else 0 end) - (case when t.distance_km < 1 then 1 else 0 end)
    )::real as base_score
  ) b
  cross join lateral (
    select
      t.name ~* '\y(peak|summit)\y' or exists (
        select 1 from apex_private.feature_points f
        where f.kind = 'summit' and st_dwithin(f.point, t.line, 150)
      ) as is_summit,
      -- Many unnamed waterfalls are minor, so those have to be closer.
      t.name ~* '\y(falls|waterfall)\y' or exists (
        select 1 from apex_private.feature_points f
        where f.kind = 'waterfall' and st_dwithin(f.point, t.line, 300)
          and (f.name <> '' or st_dwithin(f.point, t.line, 100))
      ) as is_waterfall,
      t.name ~* '\ylake\y' or exists (
        select 1 from apex_private.feature_points f
        where f.kind = 'lake' and st_dwithin(f.point, t.line, 300)
      ) as is_lake
  ) flags
  where only_state is null or t.in_state = only_state
  on conflict (trail_id) do update set
    state = excluded.state, base_score = excluded.base_score, well_known = excluded.well_known,
    clutter = excluded.clutter, is_summit = excluded.is_summit, is_waterfall = excluded.is_waterfall,
    is_lake = excluded.is_lake, effort = excluded.effort, tag = excluded.tag;
  get diagnostics scored = row_count;
  return scored;
end;
$$;

-- "Near me" with nothing else asked for: the best hikes within 10 miles, and the
-- best ones worth a drive, up to 60. The nearest trail is rarely a good one and
-- the famous one is rarely near, so each half is scored for itself: a real
-- length and some climb count, and a famous place counts most far away.
-- `away_m` tells the halves apart.
create or replace function public.trails_near_mix(
  lon double precision, lat double precision, each integer default 10
)
returns table (
  id uuid, name text, region text, tag text, well_known boolean,
  lon double precision, lat double precision, away_m double precision
)
language sql
stable
security definer
set search_path = public, extensions
set jit = off
set enable_seqscan = off
set work_mem = '16MB'
as $$
  with here as (
    select st_setsrid(st_makepoint($1, $2), 4326)::geography as g
    where $1 between -180 and 180 and $2 between -90 and 90
  ),
  near as (
    select t.id, t.name, t.region, s.tag, coalesce(s.well_known, false) as known,
      coalesce(t.trailhead::geometry, st_startpoint(t.path::geometry)) as start,
      st_distance(coalesce(t.trailhead, t.path), here.g) as away,
      coalesce(s.base_score, 0)
        + least((case when t.shape is null then t.distance_km * 2 else t.distance_km end)::double precision, 6) / 3
        + least(coalesce(t.elevation_gain_m, 0), 300) / 150.0
        -- The score counts a greenway as clutter. Close to a city it's the hike there is.
        + case when s.clutter and t.name ~* '\ygreenway\y'
            and not exists (select 1 from apex_private.trail_audit a where a.trail_id = t.id) then 1 else 0 end
        -- Along a road: only when there is little else.
        - case when exists (select 1 from apex_private.trail_audit a where a.trail_id = t.id) then 2 else 0 end
        - case when t.name ~* '\y(connector|unofficial|horse|bike|bikeway|academy|mall|cycleway|spur|access)\y' then 3 else 0 end
        as score
    from here
    join public.trails t on (t.trailhead is not null and st_dwithin(t.trailhead, here.g, 96561))
      or (t.trailhead is null and st_dwithin(t.path, here.g, 96561))
    left join lateral (select * from apex_private.trail_search r where r.trail_id = t.id offset 0) s on true
    where t.source = 'catalog'
      and not apex_private.not_open(t.name)
      and not exists (select 1 from apex_private.trail_audit a where a.trail_id = t.id and a.verdict = 'road' offset 0)
  ),
  scored as (
    select n.*, n.away < 16093.44 as close,
      -- 10 miles cost a point close by; further out, 12 do.
      n.score - n.away / (case when n.away < 16093.44 then 16093.44 else 19312.1 end)
        + case when n.away >= 16093.44 and n.known then 1 else 0 end as total
    from near n
  ),
  -- A trail mapped in pieces is one trail to a hiker.
  once as (
    select distinct on (s.close, lower(s.name), lower(s.region)) s.*
    from scored s order by s.close, lower(s.name), lower(s.region), s.total desc, s.id
  ),
  ranked as (
    select o.*, row_number() over (partition by o.close order by o.total desc, o.name, o.id) as place from once o
  )
  select r.id, r.name, r.region, r.tag, r.known, st_x(r.start), st_y(r.start), r.away
  from ranked r
  where r.place <= least(greatest(coalesce($3, 10), 1), 25)
  order by r.close desc, r.place;
$$;

revoke all on function public.trails_near_mix(double precision, double precision, integer) from public;
grant execute on function public.trails_near_mix(double precision, double precision, integer) to anon, authenticated;
