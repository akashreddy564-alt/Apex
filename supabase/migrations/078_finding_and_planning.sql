-- 078: finding a hike, planning the next one, and a club's front page.
--
-- Finding uses rules a person can check, and says which ones applied:
--   Every limit in the search is a hard one. A route that breaks one is out. A
--   route that can't be checked against one is listed apart, as needing
--   confirmation, with what's missing. A short list stays short.
--   Order: saved (3), not in my log (2), most would repeat it (2), loved by
--   people I follow whose taste matches mine (1), then the longest since a
--   leader took it, then by name. No percentages and nothing invented.
--   "Not in my log" means just that. Someone may have been there without Apex.
--
-- Safe to run more than once. Needs 077.

create or replace function public.find_club_routes(p_club uuid, p_wants jsonb default '{}', p_mode text default 'best', p_text text default '', p_offset integer default 0)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  w jsonb;
  place geography;
  leads boolean;
  words text := lower(apex_private.one_line(p_text, 60));
  result jsonb;
begin
  perform apex_private.need_level(p_club, 1);
  perform apex_private.hit('club_find');
  if p_mode is null or p_mode not in ('best', 'new', 'again', 'rested', 'name') then raise exception 'No such order'; end if;
  w := apex_private.clean_wants(p_wants, true);
  leads := apex_private.club_level(p_club) >= 2;
  if w ? 'near' then place := st_setsrid(st_makepoint((w -> 'near' ->> 'lon')::float8, (w -> 'near' ->> 'lat')::float8), 4326)::geography; end if;
  perform apex_private.publish_figures(p_club);
  with mine as materialized (
    select l.trail_id from public.hike_logs l where l.user_id = auth.uid()
    union select i.trail_id from public.hike_imports i where i.user_id = auth.uid() and i.kind = 'hike'
  ), done as materialized (
    select distinct h.done_route_id as id from public.club_answers a join public.club_hikes h on h.id = a.hike_id and h.status = 'closed' where a.user_id = auth.uid() and a.attended = 'full'
  ), loved as materialized (select t.trail_id, t.lovers from public.taste_picks(50) t
  ), led as materialized (select h.done_route_id as id, max(h.hike_on) as last_on from public.club_hikes h where h.club_id = p_club and h.status = 'closed' group by 1
  ), x as materialized (
    select r as route, r.id, lower(r.name) as called, apex_private.effort_level(r.distance_m::float8, r.gain_m::float8) as level, led.last_on, loved.lovers,
      exists (select 1 from public.club_route_saves s where s.route_id = r.id and s.user_id = auth.uid()) as saved,
      not (coalesce(r.trail_id in (select m.trail_id from mine m), false) or r.id in (select d.id from done d where d.id is not null)) as unlogged,
      coalesce(g.shown ->> 'most' = 'yes' or (g.shown -> 'counts' ->> 'yes')::integer * 2 > (g.shown ->> 'n')::integer, false) as liked, coalesce((g.shown ->> 'n')::integer, 0) as sayers,
      (select z.again from apex_private.route_again(p_club, r.id) z where z.user_id = auth.uid()) = 'yes' as i_would,
      case when place is not null then (select st_distance(coalesce(t.trailhead, st_startpoint(t.path::geometry)::geography), place) from public.trails t where t.id = r.trail_id and t.source = 'catalog') end as away_m
    from public.club_routes r
    left join led on led.id = r.id left join loved on loved.trail_id = r.trail_id
    left join public.club_figures g on g.kind = 'again' and g.about = r.id and not g.hidden
    where r.club_id = p_club and r.status = 'shared' and (words = '' or position(words in lower(r.name)) > 0 or position(words in lower(r.area)) > 0)
  ), judged as materialized (
    select x.*, array_remove(array[
        case when w ? 'levels' and x.level is null then 'level' end,
        case when w ? 'max_gain_m' and (x.route).gain_m is null then 'climb' end,
        case when w ? 'paces' and (x.route).pace is null then 'pace' end,
        case when w ? 'avoid' and (x.route).terrain = '{}' then 'terrain' end,
        case when place is not null and x.away_m is null then 'place' end], null) as missing
    from x
    where coalesce((x.route).distance_m >= (w ->> 'min_m')::numeric, true) and coalesce((x.route).distance_m <= (w ->> 'max_m')::numeric, true)
      and coalesce((x.route).gain_m <= (w ->> 'max_gain_m')::numeric, true)
      and (not w ? 'levels' or x.level is null or w -> 'levels' @> to_jsonb(x.level) or w -> 'levels' @> to_jsonb(x.level::text))
      and (not w ? 'paces' or (x.route).pace is null or w -> 'paces' ? (x.route).pace)
      and (not w ? 'avoid' or not (x.route).terrain && array(select jsonb_array_elements_text(w -> 'avoid')))
      and (place is null or x.away_m is null or x.away_m <= (w -> 'near' ->> 'km')::float8 * 1000)
      and case p_mode when 'new' then x.unlogged when 'again' then x.liked or coalesce(x.i_would, false) else true end
  ), placed as (
    select j.*, row_number() over (partition by j.missing = '{}' order by
      case when p_mode in ('best', 'new') then 3 * j.saved::integer + 2 * j.unlogged::integer + 2 * j.liked::integer + (j.lovers is not null)::integer end desc nulls last,
      case when p_mode = 'again' then j.liked end desc nulls last, case when p_mode = 'again' then j.sayers end desc nulls last,
      case when p_mode <> 'name' then coalesce(j.last_on, '-infinity'::date) end, j.called, j.id) as n,
      count(*) over (partition by j.missing = '{}') as total
    from judged j
  ), told as (
    select p.n, p.total, p.missing, apex_private.route_json(p.route) || jsonb_build_object('away_m', p.away_m, 'missing', to_jsonb(p.missing), 'why', to_jsonb(array_remove(array[
        case when w ? 'min_m' or w ? 'max_m' then 'distance' end, case when w ? 'levels' and p.level is not null then 'level' end, case when w ? 'paces' and (p.route).pace is not null then 'pace' end,
        case when w ? 'max_gain_m' and (p.route).gain_m is not null then 'climb' end, case when p.away_m is not null then 'place' end,
        case when p.saved then 'saved' end, case when p.unlogged then 'new' end, case when p.liked then 'again' end, case when coalesce(p.i_would, false) then 'mine' end, case when p.lovers is not null then 'loved' end], null)), 'lovers', p.lovers) as one
    from placed p where (p.missing = '{}' and p.n > greatest(coalesce(p_offset, 0), 0) and p.n <= greatest(coalesce(p_offset, 0), 0) + 20) or (p.missing <> '{}' and p.n <= 20)
  )
  select jsonb_build_object('routes', coalesce(jsonb_agg(t.one order by t.n) filter (where t.missing = '{}'), '[]'), 'total', (select coalesce(max(p.total), 0) from placed p where p.missing = '{}'),
    'unsure', coalesce(jsonb_agg(t.one order by t.n) filter (where t.missing <> '{}'), '[]'), 'unsure_total', (select coalesce(max(p.total), 0) from placed p where p.missing <> '{}')) into result from told t;
  return result;
end;
$$;

-- For leaders: every route, drafts and retired ones too.
create or replace function public.club_routes_list(p_club uuid, p_status text default 'shared')
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when apex_private.club_level(p_club) >= 2 then coalesce((select jsonb_agg(apex_private.route_json(r) order by lower(r.name), r.id) from (
    select * from public.club_routes y where y.club_id = p_club and y.status = p_status order by lower(y.name), y.id limit 200) r), '[]') end
$$;

-- ---------------------------------------------------------------------------
-- Searches and preferences
-- ---------------------------------------------------------------------------
create or replace function public.my_hike_setup(p_club uuid default null)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when auth.uid() is not null and public.clubs_enabled() then jsonb_build_object(
    'wants', coalesce((select p.wants from public.hike_preferences p where p.user_id = auth.uid()), '{}'),
    'mine', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'wants', s.wants) order by lower(s.name), s.id) from public.hike_searches s where s.user_id = auth.uid()), '[]'),
    'club', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'wants', s.wants) order by lower(s.name), s.id) from public.hike_searches s where s.club_id = p_club and apex_private.club_level(p_club) >= 1), '[]')) end
$$;

create or replace function public.save_hike_preferences(p_wants jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  insert into public.hike_preferences as h (user_id, wants) values (auth.uid(), apex_private.clean_wants(p_wants, false))
  on conflict (user_id) do update set wants = excluded.wants, updated_at = now();
end;
$$;

-- p_club null saves it for yourself; a club's needs a leader.
create or replace function public.save_hike_search(p_name text, p_wants jsonb, p_club uuid default null, p_search uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  clean text := apex_private.one_line(p_name, 40);
  saved uuid;
begin
  perform apex_private.need_account();
  if p_club is not null then perform apex_private.need_level(p_club, 2); end if;
  if char_length(clean) < 2 then raise exception 'Give the search a name'; end if;
  if p_search is not null then
    update public.hike_searches s set name = clean, wants = apex_private.clean_wants(p_wants, false), updated_at = now()
    where s.id = p_search and ((p_club is null and s.user_id = auth.uid()) or (p_club is not null and s.club_id = p_club)) returning s.id into saved;
    if saved is null then raise exception 'That search is gone'; end if;
    return saved;
  end if;
  if (select count(*) from public.hike_searches s where (p_club is null and s.user_id = auth.uid()) or s.club_id = p_club) >= 30 then raise exception 'That''s 30 searches. Delete one first'; end if;
  insert into public.hike_searches (user_id, club_id, name, wants) values (case when p_club is null then auth.uid() end, p_club, clean, apex_private.clean_wants(p_wants, false)) returning id into saved;
  return saved;
end;
$$;

create or replace function public.delete_hike_search(p_search uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare s public.hike_searches%rowtype;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into s from public.hike_searches x where x.id = p_search;
  if s.club_id is not null then perform apex_private.need_level(s.club_id, 2);
  elsif s.user_id is distinct from auth.uid() then raise exception 'That search is gone'; end if;
  delete from public.hike_searches x where x.id = p_search;
end;
$$;

-- ---------------------------------------------------------------------------
-- Shortlists: up to five routes a leader compares, then shares with members
-- ---------------------------------------------------------------------------
create or replace function public.save_shortlist(p_club uuid, p_title text, p_note text, p_routes uuid[], p_shared boolean, p_list uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  clean text := apex_private.one_line(p_title, 80);
  list uuid;
begin
  perform apex_private.need_level(p_club, 2);
  perform apex_private.hit('club_plan');
  if char_length(clean) < 2 then raise exception 'Give the shortlist a name'; end if;
  if coalesce(cardinality(p_routes), 0) not between 1 and 5 then raise exception 'Pick one to five routes'; end if;
  if (select count(*) from public.club_routes r where r.club_id = p_club and r.status = 'shared' and r.id = any (p_routes)) <> (select count(distinct x) from unnest(p_routes) x) then raise exception 'Pick routes from the club''s library'; end if;
  if p_list is null then
    insert into public.club_shortlists (club_id, title, note, shared, created_by) values (p_club, clean, apex_private.some_lines(p_note, 400), coalesce(p_shared, false), auth.uid()) returning id into list;
  else
    update public.club_shortlists s set title = clean, note = apex_private.some_lines(p_note, 400), shared = coalesce(p_shared, false), updated_at = now() where s.id = p_list and s.club_id = p_club returning s.id into list;
    if list is null then raise exception 'That shortlist is gone'; end if;
    delete from public.club_shortlist_routes x where x.shortlist_id = list;
  end if;
  insert into public.club_shortlist_routes (shortlist_id, club_id, route_id, place)
  select list, p_club, y.r, row_number() over (order by y.n) from (select u.r, min(u.n) as n from unnest(p_routes) with ordinality u(r, n) group by u.r) y;
  return list;
end;
$$;

create or replace function public.delete_shortlist(p_list uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform apex_private.need_level((select s.club_id from public.club_shortlists s where s.id = p_list), 2);
  delete from public.club_shortlists s where s.id = p_list;
end;
$$;

create or replace function public.club_shortlist(p_list uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', s.id, 'title', s.title, 'note', s.note, 'shared', s.shared, 'leads', l.v >= 2, 'club', jsonb_build_object('id', k.id, 'slug', k.slug, 'name', k.name),
    'routes', coalesce((select jsonb_agg(apex_private.route_json(r) order by x.place) from public.club_shortlist_routes x join public.club_routes r on r.id = x.route_id and r.status <> 'draft' where x.shortlist_id = s.id), '[]'))
  from public.club_shortlists s join public.clubs k on k.id = s.club_id cross join lateral (select apex_private.club_level(s.club_id) as v) l
  where s.id = p_list and l.v >= case when s.shared then 1 else 2 end
$$;

-- ---------------------------------------------------------------------------
-- The club's front page. Null to anyone who isn't in it, or if there isn't one.
-- ---------------------------------------------------------------------------
create or replace function public.club_home(p_slug text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  k public.clubs%rowtype;
  mine integer;
  today date;
begin
  select * into k from public.clubs x where x.slug = p_slug;
  mine := apex_private.club_level(k.id);
  if mine = 0 then return null; end if;
  today := (now() at time zone k.time_zone)::date;
  perform apex_private.publish_figures(k.id);
  return jsonb_build_object(
    'club', jsonb_build_object('id', k.id, 'slug', k.slug, 'name', k.name, 'region', k.region, 'about', k.about, 'today', today),
    'role', (select p.role from public.club_people p where p.club_id = k.id and p.user_id = auth.uid()),
    'offered', exists (select 1 from public.club_offers o where o.club_id = k.id and o.to_user = auth.uid() and o.expires_at > now()),
    'next', (select apex_private.hike_json(h) from public.club_hikes h where h.club_id = k.id and h.status = 'published' and h.hike_on >= today order by h.hike_on, h.created_at limit 1),
    'recent', (select apex_private.hike_json(h) from public.club_hikes h where h.club_id = k.id and h.status = 'closed' order by h.hike_on desc, h.closed_at desc limit 1),
    -- Changed by the leader since they answered, or never answered, in the last month.
    'to_answer', (select count(*) from public.club_hikes h left join public.club_answers a on a.hike_id = h.id and a.user_id = auth.uid()
      where h.club_id = k.id and h.status = 'closed' and ((a.hike_id is null and h.hike_on > today - 30) or a.answered_at < h.corrected_at)),
    'routes', (select count(*) from public.club_routes r where r.club_id = k.id and r.status = 'shared'),
    'shortlists', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'shared', s.shared) order by s.updated_at desc) from (
      select * from public.club_shortlists y where y.club_id = k.id and (y.shared or mine >= 2) order by y.updated_at desc limit 10) s), '[]'),
    -- Two fixed stretches only: a choice of dates would let someone single out a hike.
    'sums', (select jsonb_object_agg(x.name, (
        select jsonb_build_object('hikes', count(*), 'route_m', coalesce(sum(h.done_distance_m), 0), 'told', count(g.id), 'participant_m', coalesce(sum((g.shown ->> 'participant_m')::numeric), 0))
        from public.club_hikes h left join public.club_figures g on g.kind = 'took' and g.about = h.id and not g.hidden and g.shown ? 'participant_m'
        where h.club_id = k.id and h.status = 'closed' and h.hike_on >= x.since)) from (values ('year', date_trunc('year', today::timestamp)::date), ('all', '-infinity'::date)) x(name, since)),
    'lead', case when mine >= 2 then jsonb_build_object(
      'to_close', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'title', h.title, 'hike_on', h.hike_on) order by h.hike_on) from public.club_hikes h where h.club_id = k.id and h.status = 'published' and h.hike_on <= today), '[]'),
      'drafts', (select count(*) from public.club_hikes h where h.club_id = k.id and h.status = 'draft'), 'draft_routes', (select count(*) from public.club_routes r where r.club_id = k.id and r.status = 'draft'),
      'hikes', (select count(*) from public.club_hikes h where h.club_id = k.id and h.status in ('published', 'closed'))) end,
    'admin', case when mine >= 3 then jsonb_build_object('waiting', (select count(*) from public.club_people p where p.club_id = k.id and p.state = 'pending'), 'people', (select count(*) from public.club_people p where p.club_id = k.id and p.state = 'approved'),
      'links', (select count(*) from public.club_invites i where i.club_id = k.id)) end);
end;
$$;

-- Everything clubs and imports hold about the caller. Works while clubs are off.
create or replace function public.my_club_data()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when auth.uid() is not null then jsonb_build_object(
    'memberships', coalesce((select jsonb_agg(jsonb_build_object('request', p.ref, 'state', p.state, 'role', p.role, 'asked_at', p.asked_at, 'club', case when p.state = 'approved' then k.name end, 'club_id', case when p.state = 'approved' then k.id end)) from public.club_people p join public.clubs k on k.id = p.club_id where p.user_id = auth.uid()), '[]'),
    'answers', coalesce((select jsonb_agg(to_jsonb(a) - 'user_id' - 'club_id' || jsonb_build_object('hike_on', h.hike_on, 'note', (select n.body from public.club_hike_notes n where n.hike_id = a.hike_id and n.user_id = a.user_id)) order by h.hike_on) from public.club_answers a join public.club_hikes h on h.id = a.hike_id where a.user_id = auth.uid()), '[]'),
    'imports', coalesce((select jsonb_agg(to_jsonb(i) - 'user_id' - 'fingerprint' order by i.hiked_on) from public.hike_imports i where i.user_id = auth.uid()), '[]'),
    'searches', coalesce((select jsonb_agg(jsonb_build_object('name', s.name, 'wants', s.wants)) from public.hike_searches s where s.user_id = auth.uid()), '[]'),
    'preferences', (select p.wants from public.hike_preferences p where p.user_id = auth.uid()),
    'saved_routes', coalesce((select jsonb_agg(s.route_id) from public.club_route_saves s where s.user_id = auth.uid()), '[]')) end
$$;

-- Routes the caller saved, in clubs they're still in, newest first.
create or replace function public.my_saved_routes()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(apex_private.route_json(r) || jsonb_build_object('club', jsonb_build_object('id', k.id, 'slug', k.slug, 'name', k.name)) order by s.saved_at desc, r.id), '[]')
  from public.club_route_saves s join public.club_routes r on r.id = s.route_id and r.status = 'shared' join public.clubs k on k.id = r.club_id
  where s.user_id = auth.uid() and apex_private.club_level(k.id) >= 1
$$;

select apex_private.close_functions(array['my_saved_routes', 'find_club_routes', 'club_routes_list', 'my_hike_setup', 'save_hike_preferences', 'save_hike_search', 'delete_hike_search', 'save_shortlist', 'delete_shortlist', 'club_shortlist', 'club_home', 'my_club_data']);
