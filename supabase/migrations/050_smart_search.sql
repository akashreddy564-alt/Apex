-- 050: smarter trail search. Places, scores, and three functions for the app.
--
-- Design: docs/superpowers/specs/2026-12-11-smart-trail-search-design.md
--   find_places      outdoor places by name ("Zion", "Mount Si")
--   trails_by_place  trails near a point or in a state, well known first or nearest first
--   search_trails    trails by name or town, better known first among equal matches
-- The data comes from scripts/catalog/load_places.py, which then calls
-- apex_private.rebuild_trail_search for the scores. Until it has run, the
-- functions work but nothing is well known and no trail has a tag.
--
-- search_catalog, catalog_near and popular_near stay as they are for app
-- versions already installed. No trail row is edited.
--
-- Safe to run more than once.

-- The foreign key and the index below hold up writes to public.trails while they
-- are made. If something is already holding the table, give up after 5 seconds
-- instead of making every hiker wait behind this; then run the file again.
set lock_timeout = '5s';

-- Well-known outdoor places (Wikidata, CC0). languages: how many Wikipedias cover it.
create table if not exists apex_private.notable_places (
  qid text primary key,
  name text not null,
  kind text not null,
  state text,
  point geography(Point, 4326) not null,
  languages integer not null
);

-- Summits, lakes and waterfalls (USGS GNIS, ids 'gnis/...') and more waterfalls
-- (OpenStreetMap, ids 'osm/...', name '' when it has none).
create table if not exists apex_private.feature_points (
  id text primary key,
  name text not null,
  kind text not null,
  state text,
  point geography(Point, 4326) not null
);

-- Paths that mappers graded alpine, where hands are needed: OpenStreetMap
-- sac_scale 4 to 6, ids 'osm/...'.
create table if not exists apex_private.graded_lines (
  id text primary key,
  grade smallint not null check (grade between 4 and 6),
  line geography(LineString, 4326) not null check (st_npoints(line::geometry) > 1)
);

-- Trails that are never called well known, whatever they score: they need ropes,
-- climbing or a canyoneering permit, and no rule below can tell. Still found by
-- name and in nearby lists. A trail's id is the same in every database. No
-- foreign key, so this file also runs where the trails aren't loaded.
create table if not exists apex_private.not_well_known (
  trail_id uuid primary key,
  reason text not null
);

-- One row per catalog trail, written by rebuild_trail_search.
create table if not exists apex_private.trail_search (
  trail_id uuid primary key references public.trails (id) on delete cascade,
  state text,
  base_score real not null,
  well_known boolean not null,
  clutter boolean not null,
  is_summit boolean not null,
  is_waterfall boolean not null,
  is_lake boolean not null,
  effort text check (effort in ('easier', 'harder')),
  tag text check (tag in ('waterfall', 'summit', 'lake'))
);

alter table apex_private.notable_places enable row level security;
alter table apex_private.feature_points enable row level security;
alter table apex_private.graded_lines enable row level security;
alter table apex_private.not_well_known enable row level security;
alter table apex_private.trail_search enable row level security;
revoke all on apex_private.notable_places from public, anon, authenticated;
revoke all on apex_private.feature_points from public, anon, authenticated;
revoke all on apex_private.graded_lines from public, anon, authenticated;
revoke all on apex_private.not_well_known from public, anon, authenticated;
revoke all on apex_private.trail_search from public, anon, authenticated;

insert into apex_private.not_well_known (trail_id, reason) values
  ('0c83fac8-265e-5864-a777-9b4ac76a741d', 'The Brothers Trail #821, WA: the way to an alpine climb with snow and rock'),
  ('d56b8b12-b751-5959-98dc-f77198fcc56c', 'Sloan Peak Trail, WA: the way to a glacier and rock climb'),
  ('12475b9c-6f91-5256-b9a9-34d7bf55aa47', 'Mt. Daniel, WA: the summit is reached over snow or glacier and rock'),
  ('5da087d0-f991-58bf-8985-1801ce80f178', 'The Subway, UT: canyon that needs a permit, with ropes and swims from the top'),
  ('fa90f542-f92d-5544-a8b7-0284d1bcc12d', 'The Subway Bottom-Up Approach, UT: needs the same permit'),
  ('33972518-7f08-5eca-983d-89943371c58c', 'The Subway Top-Down Approach, UT: needs a permit, ropes and swims'),
  ('e65b2d45-678b-5bbd-bb46-a43754f5ee8f', 'Zion Narrows Top-Down Hiking Route, UT: needs a permit; a long day or a night in a canyon that floods'),
  ('4b726d8c-2358-5ac1-96df-4dad7c9cee3d', 'Three Fingers-Goat Flats-Saddle Lake Trail, WA: the top is reached over a glacier, rock and ladders'),
  ('9c6845e4-5774-567e-93dc-16a5f7473de7', 'White Chuck Mountain Trail, WA: the way to a rock scramble, with no trail to the top'),
  ('81ead912-e140-5806-81bd-f96ae12c7fac', 'Mount Pugh Trail, WA: the upper part is an exposed rock scramble, often with snow'),
  ('52672ce8-dc46-58a5-b650-da119a547376', 'Nankoweap Trail, AZ: unmaintained, exposed ledges; the hardest trail in the Grand Canyon'),
  ('5f9e164b-2c8c-50a0-b43e-af16870dd80f', 'Olomana Trail, HI: knife-edge ridge with ropes; rescues and deaths'),
  ('78a78887-e5bc-5f66-822c-152ef5c02b84', 'Route up Mount Wilson, NV: off-trail rock scramble'),
  ('601eb2c1-fc44-5a50-a207-30090c681a8a', 'Castleton Tower Trail, UT: the way to a rock climb'),
  ('86ef5ec0-1d2c-5ece-8820-3f61effbab08', 'Depot Creek Trail, WA: unmaintained climbers'' way to Mount Redoubt'),
  ('1454622d-acf3-5862-8f18-c3bdbf3b87db', 'Kaleetan Peak Trail, WA: ends in an exposed rock scramble'),
  ('eebc2f69-a35d-5aeb-b6c6-c34863bb2bbb', 'Tinkham Peak east boot trail, WA: climbers'' boot path to a scramble'),
  ('1a06e00b-daa6-515d-9bb5-1c8a6d8f4113', 'South-Middle Saddle Trail, WY: the way to Teton climbs, often on snow'),
  ('188ea086-2217-5ca4-9b74-b8917b694cc6', 'Lake of the Crags Trail, WY: steep unmaintained climbers'' path'),
  ('23a6934d-427b-539f-9a6e-0967fcc96b74', 'Wetterhorn Peak Trail #256, CO: the top is an exposed rock scramble'),
  ('17ce40d6-d327-5787-bdd3-20c839442034', 'North Longs Peak Trail, CO: leads to the same Longs Peak scramble'),
  ('95906993-2d60-5b45-a988-24260c1dcd2b', 'Prospect Park Parade Ground, NY: sports fields, not a hike')
on conflict (trail_id) do nothing;

create index if not exists notable_places_point_gix on apex_private.notable_places using gist (point);
create index if not exists notable_places_name_trgm on apex_private.notable_places using gin (lower(name) gin_trgm_ops);
create index if not exists feature_points_point_gix on apex_private.feature_points using gist (point);
create index if not exists graded_lines_line_gix on apex_private.graded_lines using gist (line);
-- For text in thousands of names, which search_trails only looks for at the
-- start of a name or town.
create index if not exists trails_catalog_name_prefix on public.trails (lower(name) text_pattern_ops) where source = 'catalog';
create index if not exists trails_catalog_region_prefix on public.trails (lower(region) text_pattern_ops) where source = 'catalog';
-- Reading every trail takes about a second on the live server, so a search by
-- state needs its own index.
create index if not exists trails_catalog_state_idx on public.trails (state) where source = 'catalog';

-- ---------------------------------------------------------------------------
-- Scores.
-- ---------------------------------------------------------------------------

-- The state of a trail that doesn't carry one (the curated trails): from the
-- end of its region ("Blairsville, GA"), else from the GNIS feature nearest its
-- trailhead or line. With no point either, null.
create or replace function apex_private.state_from_region(region text, start geography)
returns text
language sql
stable
set search_path = public, extensions
as $$
  select coalesce(
    substring($1 from ', ([A-Z]{2})$'),
    case when $2 is not null then (
      select f.state from apex_private.feature_points f where f.id like 'gnis/%' order by f.point <-> $2 limit 1
    ) end
  );
$$;

-- Whether a trail looks like a climbing route, which is never called well known:
-- by its name, because it follows paths graded alpine for 100 m or more, or
-- because it is too steep to be an ordinary hike. Following means within 10 m:
-- catalog lines are simplified by up to 6 m, and with a wider band a trail that
-- merely crosses a graded path would count. Steep is 300 m up for each km of the
-- line, or 400 m up or down over any 1 km of it.
-- elevation_gain_m is one way, as the line is; distance_km is there and back on
-- most curated trails, so the line is measured when there is one.
create or replace function apex_private.looks_like_climb(name text, gain_m integer, km numeric, line geography, profile jsonb)
returns boolean
language sql
stable
set search_path = public, extensions
as $$
  select $1 ~* '\y(climb(ing|er|ers)?|couloir|scramble|mountaineer(ing|s)?|boot ?path|(winter|glacier) route)\y|route #|\yapproach$|\ytraverse( trail)?$'
    or coalesce((
      select st_length(st_intersection($4::geometry, st_union(st_buffer(g.line, 10)::geometry))::geography) >= 100
      from apex_private.graded_lines g
      where g.grade >= 4 and st_dwithin(g.line, $4, 10)
    ), false)
    or coalesce($2 / nullif(coalesce(st_length($4) / 1000, $3), 0) >= 300, false)
    or coalesce((
      -- The points of long lines are far apart, so the elevation exactly 1 km
      -- back is read between the two points around it.
      select max(abs(z - (z0 + (z1 - z0) * coalesce((d - 1000 - d0) / nullif(d1 - d0, 0), 0)))) >= 400
      from (
        select d, z,
          last_value(d) over before as d0, last_value(z) over before as z0,
          first_value(d) over since as d1, first_value(z) over since as z1
        from (
          select (e ->> 'distance_m')::double precision as d, (e ->> 'elevation_m')::double precision as z
          from jsonb_array_elements(case when jsonb_typeof($5) = 'array' then $5 end) e
        ) points
        window before as (order by d range between unbounded preceding and 1000 preceding),
          since as (order by d range between 1000 preceding and current row)
      ) spans
    ), false);
$$;

-- Scores every catalog trail, or those of one state. Returns how many it scored.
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
      c.name ~* '\y(greenway|bike|bikeway|cycleway|cycle ?(track|path)|street path|mall|beltline|connector|unofficial|academy|horse|boulevard)\y|(?<!hiking )route$' as clutter,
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

-- Whether a trail's name says it is not built or not open: in brackets, "(planned)",
-- "(proposed segment)", or at the end after a dash, "- closed". Anywhere else the
-- words are part of a name ("Closed Canyon").
create or replace function apex_private.not_open(name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select $1 ~* '([(\[]\s*|\s[-–—]\s*)((currently|temporarily|permanently) )?(planned|proposed|future|under construction|closed|abandoned|decommissioned|not (yet )?(open|built))( (trail|path|route|segment|section|extension|connection|connector))?\s*([)\]]|$)';
$$;

revoke all on function apex_private.not_open(text) from public, anon, authenticated;
revoke all on function apex_private.state_from_region(text, geography) from public, anon, authenticated;
revoke all on function apex_private.looks_like_climb(text, integer, numeric, geography, jsonb) from public, anon, authenticated;
revoke all on function apex_private.rebuild_trail_search(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The functions the app calls. They read catalog trails only and work signed
-- out. Three planner settings matter on the live server, where reading every
-- trail takes about a second:
--   force_custom_plan   the filters are mostly null, and a plan made without the
--                       values couldn't use the indexes
--   enable_seqscan off  Postgres expects one trail near a point and gets
--                       thousands, so it may read all the scores for each one
--   jit off             past a cost, a plan is compiled before it runs, and with
--                       a new plan for every call that would be every time
-- ---------------------------------------------------------------------------

-- Lower case, with "mt" and "mt." spelled out as "mount", and "mtn" as
-- "mountain". A last "mt" is Montana ("Helena, MT") and stays. The app does the
-- same in lib/mountWords.ts.
create or replace function apex_private.spell_mount(words text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(regexp_replace(lower($1), '\ymtn\y\.?', 'mountain', 'g'), '\ymt\y\.?\s*(?=[[:alnum:]])', 'mount ', 'g');
$$;

-- LIKE patterns for every way to write a spelled-out text, so the indexes on
-- the names as they are written can find them all.
create or replace function apex_private.spellings(spelled text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array_agg(distinct '%' || regexp_replace(regexp_replace($1, '\ymount\y(?=\s*[[:alnum:]])', mount, 'g'), '\ymountain\y', mountain, 'g') || '%')
  from unnest(array['mount', 'mt', 'mt.']) mount, unnest(array['mountain', 'mtn', 'mtn.']) mountain;
$$;

revoke all on function apex_private.spell_mount(text) from public, anon, authenticated;
revoke all on function apex_private.spellings(text) from public, anon, authenticated;

create or replace function public.find_places(
  q text,
  near_lon double precision default null,
  near_lat double precision default null,
  lim integer default 5
)
returns table (
  id text, name text, kind text, state text,
  lon double precision, lat double precision, languages integer, away_m double precision
)
language plpgsql
stable
security definer
set search_path = public, extensions
set plan_cache_mode = force_custom_plan
set jit = off
as $$
declare
  term text := apex_private.spell_mount(left(btrim(coalesce(q, '')), 60));
  -- What LIKE treats as a wildcard is plain text here.
  pattern text := regexp_replace(term, '([\\%_])', '\\\1', 'g');
  here geography := case
    when near_lon between -180 and 180 and near_lat between -90 and 90
    then st_setsrid(st_makepoint(near_lon, near_lat), 4326)::geography end;
begin
  -- As in search_trails: one or two letters are in half the names.
  if length(regexp_replace(term, '[^[:alnum:]]', '', 'g')) < 3 then return; end if;
  return query
  select p.qid, p.name, p.kind, p.state, st_x(p.point::geometry), st_y(p.point::geometry), p.languages,
    st_distance(p.point, here)
  from apex_private.notable_places p
  where lower(p.name) like any (apex_private.spellings(pattern))
  order by
    (term in (apex_private.spell_mount(p.name), regexp_replace(apex_private.spell_mount(p.name), ' (national|state) park( (and|&) preserve)?$', ''))) desc,
    -- Where a word of the name starts with it, the best known first; then the rest.
    (' ' || translate(apex_private.spell_mount(p.name), '-–/(', '    ') like '% ' || translate(pattern, '-–/(', '    ') || '%') desc,
    p.languages desc,
    st_distance(p.point, here),
    p.qid
  limit least(greatest(coalesce(lim, 5), 1), 50);
end;
$$;

-- The work behind trails_by_place, which can't be plpgsql itself: it takes and
-- returns a lon and a lat.
create or replace function apex_private.trails_around(
  here geography, radius_m integer, in_state text, known boolean,
  feature text, effort text, shape text, lim integer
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
  by_score boolean := $4 is true or $1 is null;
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
      and ($1 is null
        or (t.trailhead is not null and st_dwithin(t.trailhead, $1, radius))
        or (t.trailhead is null and st_dwithin(t.path, $1, radius)))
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

revoke all on function apex_private.trails_around(geography, integer, text, boolean, text, text, text, integer) from public, anon, authenticated;

create or replace function public.trails_by_place(
  lon double precision default null,
  lat double precision default null,
  radius_m integer default 64374,
  st text default null,
  known boolean default null,
  feature text default null,
  effort text default null,
  shape text default null,
  lim integer default 30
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
-- Sorting a few thousand trails spills to disk with the default 2 MB.
set work_mem = '16MB'
as $$
  select a.*
  from apex_private.trails_around(
    case when $1 between -180 and 180 and $2 between -90 and 90
      then st_setsrid(st_makepoint($1, $2), 4326)::geography end,
    $3, $4, $5, $6, $7, $8, $9
  ) a;
$$;

-- Finds what search_catalog (047) finds, from 3 letters up.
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

revoke all on function public.find_places(text, double precision, double precision, integer) from public;
revoke all on function public.trails_by_place(double precision, double precision, integer, text, boolean, text, text, text, integer) from public;
revoke all on function public.search_trails(text, text, double precision, double precision, text, text, text, integer) from public;
grant execute on function public.find_places(text, double precision, double precision, integer) to anon, authenticated;
grant execute on function public.trails_by_place(double precision, double precision, integer, text, boolean, text, text, text, integer) to anon, authenticated;
grant execute on function public.search_trails(text, text, double precision, double precision, text, text, text, integer) to anon, authenticated;

reset lock_timeout;
