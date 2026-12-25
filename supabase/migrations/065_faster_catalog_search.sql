-- 065: search_catalog stops reading every trail.
--
-- "Pick a trail" and past hikes still search with this one (the search page
-- moved to search_trails in 050). Its every-word condition couldn't use an
-- index, so each search checked all 70,000 trails: 1 to 11 seconds, and signed
-- out calls are stopped at 3.
--
-- Same arguments, columns and order, so every installed version gets it. What
-- changed is how the matches are found:
--   Every word   a typed word has no spaces, so it is always inside the name or
--                inside the town. The longest is looked up in their indexes
--                first, then the rest are checked.
--   Typos        names that only resemble the text always sort after the ones
--                that have it, so they are looked for only when those don't
--                fill the list. When the text says "trail" (or "trai", half
--                typed), a name must also resemble its other words. "trail" is in
--                two of three names, so "mountian trail" resembled 48,000 of them.
--   Starts       names that start with the text come first, so when those fill the
--                list nothing else is read ("trail" is in 47,000 names).
-- %, _ and \ are now plain text, as in search_trails. Trails that tie on
-- everything keep one order (by id) instead of any.
--
-- Roads (trail_audit, from 063) stay hidden, as there. This can go live before
-- 063: it makes the same table, empty, if it isn't there yet. But 063 also
-- defines search_catalog, the slow way, so run this again right after 063.
--
-- To go back: run search_catalog from 047 again, or from 063 once that is live.
-- Safe to run again.

create table if not exists apex_private.trail_audit (
  trail_id uuid primary key references public.trails (id) on delete cascade,
  verdict text not null check (verdict in ('road', 'roadside'))
);
alter table apex_private.trail_audit enable row level security;
revoke all on apex_private.trail_audit from public, anon, authenticated;

-- Loads pg_trgm, or its setting on the function below is refused.
select similarity('trail', 'trial');

create or replace function public.search_catalog(
  q text,
  near_lon double precision default null,
  near_lat double precision default null,
  lim integer default 30
)
returns table (
  id uuid, name text, region text, distance_km numeric, elevation_gain_m integer,
  trailhead jsonb, away_m double precision
)
language plpgsql
stable
security definer
set search_path = public, extensions
-- As in 050: plan with the text itself, so the indexes can be used, and don't
-- compile a plan that runs once.
set plan_cache_mode = force_custom_plan
set jit = off
-- How alike a name has to be to the words around "trail" (%> below).
set pg_trgm.word_similarity_threshold = 0.4
as $$
declare
  term text := lower(left(btrim(coalesce($1, '')), 60));
  pattern text := '%' || regexp_replace(term, '([\\%_])', '\\\1', 'g') || '%';
  -- Longest first, but words many names have go last: the first narrows the search.
  words text[] := array(
    select '%' || regexp_replace(w, '([\\%_])', '\\\1', 'g') || '%'
    from unnest(regexp_split_to_array(term, '[\s,]+')) w
    where w <> ''
    order by w in ('trail', 'trails', 'trailhead', 'path', 'loop', 'hike'),
      w in ('mountain', 'mount', 'creek', 'lake', 'falls', 'canyon', 'ridge', 'peak', 'park', 'river'),
      length(w) desc, w
  );
  here geography := case
    when near_lon between -180 and 180 and near_lat between -90 and 90
    then st_setsrid(st_makepoint(near_lon, near_lat), 4326)::geography end;
  want integer := least(greatest(coalesce(lim, 30), 1), 50);
  -- The text without "trail", as far as it is typed, and other words most names have.
  core text := btrim(regexp_replace(term, '\y(tra[il]{0,3}(s|h|he|hea|head)?|path|loop|hike)\y', ' ', 'g'), ' ,');
  filler boolean := core <> term;
  matches integer;
  fuzzy boolean := false;
  starts_only boolean;
begin
  if length(term) < 2 then return; end if;
  starts_only := (
    select count(*) from (
      select 1 from public.trails t
      where t.source = 'catalog' and lower(t.name) like substr(pattern, 2)
        and not exists (select 1 from apex_private.trail_audit a where a.trail_id = t.id and a.verdict = 'road' offset 0)
      limit want
    ) c
  ) >= want;
  -- With four letters or more a typo is possible. Count the real matches, no
  -- further than a full list.
  if length(term) >= 4 and not starts_only then
    matches := (
      select count(*) from (
        select 1 from public.trails t
        where t.source = 'catalog'
          and not exists (select 1 from apex_private.trail_audit a where a.trail_id = t.id and a.verdict = 'road' offset 0)
          and (
            lower(t.name) like pattern
            or lower(t.region) like pattern
            or ((lower(t.name) like words[1] or lower(t.region) like words[1])
              and lower(t.name || ' ' || coalesce(t.region, '')) like all (words))
          )
        limit want
      ) c
    );
    fuzzy := matches < want and (not filler or length(core) >= 3);
  end if;
  return query
  select x.id, x.name, x.region, x.distance_km, x.elevation_gain_m,
    case when x.trailhead is null then null else st_asgeojson(x.trailhead)::jsonb end,
    x.away
  from (
    select t.id, t.name, t.region, t.distance_km, t.elevation_gain_m, t.trailhead,
      lower(t.name) as low,
      lower(t.name || ' ' || coalesce(t.region, '')) like all (words) as every_word,
      case when here is null or t.trailhead is null then null else st_distance(t.trailhead, here) end as away
    from public.trails t
    where t.source = 'catalog'
      and not exists (select 1 from apex_private.trail_audit a where a.trail_id = t.id and a.verdict = 'road' offset 0)
      and (
        (starts_only and lower(t.name) like substr(pattern, 2))
        or (not starts_only and lower(t.name) like pattern)
        or (not starts_only and lower(t.region) like pattern)
        or (not starts_only and (lower(t.name) like words[1] or lower(t.region) like words[1])
          and lower(t.name || ' ' || coalesce(t.region, '')) like all (words))
        or (fuzzy and not filler and lower(t.name) % term)
        or (fuzzy and filler and lower(t.name) % term and lower(t.name) %> core)
      )
  ) x
  order by
    (x.low = term) desc,
    (x.low like substr(pattern, 2)) desc,
    (x.low like pattern) desc,
    x.every_word desc,
    x.away asc nulls last,
    similarity(x.low, term) desc,
    x.name, x.id
  limit want;
end;
$$;

revoke all on function public.search_catalog(text, double precision, double precision, integer) from public;
grant execute on function public.search_catalog(text, double precision, double precision, integer) to anon, authenticated;
