-- Trail search matches each word against the name or the town, so
-- "crystal lake juneau" finds Crystal Lake Trail in Juneau, AK. Before this
-- the whole phrase had to sit inside the name or inside the region.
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
