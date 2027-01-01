-- 077: a club's routes, its hikes, and what members say afterwards.
--
-- Words
--   route     one way of doing a walk: a loop, an extension, an out-and-back.
--             Two loops in one park are two routes, even on one catalog trail.
--   club hike something a leader planned or recorded (club_hikes). Draft, then
--             published, then closed when they're back; or cancelled. Apex never
--             signs anyone up: the club's own page does.
--   answer    what one member says about one closed hike. One each.
--
-- Numbers
--   A closed hike counts once, with the distance the leader confirmed. Nothing
--   else adds a club hike: not an import, a recording or an answer.
--   participant-miles = full answers x that distance + the partial distances
--   people gave. A partial with no distance adds nothing.
--   None of it reaches personal climb, boards, streaks or feeds.
--
-- What members see of each other: nothing with a name on it, and figures only
-- from club_figures, which holds what was last published.
--   At least five people behind each figure.
--   Published at most once a week, on Monday where the club is.
--   Replaced only when three or more people's answers are different, so the
--   change never points at one.
--   Hidden at once when someone in it takes their answer back, leaves, is
--   removed or deletes their account. Working it out again straight away would
--   show what they had said.
--   Small groups are described ("most"), not counted.
-- Five people is a setting for the pilot, not a promise that nobody can guess.
--
-- Safe to run more than once. Needs 075 and 076.

insert into apex_private.rate_limits (action, max_count) values ('club_plan', 200), ('club_answer', 120), ('club_find', 600) on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.club_routes (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  -- draft: leaders only. shared: in the library. retired: kept for past hikes.
  status text not null default 'draft' check (status in ('draft', 'shared', 'retired')),
  name text not null check (char_length(name) between 2 and 80),
  area text not null default '' check (char_length(area) <= 80),
  shape text not null default 'unknown' check (shape in ('loop', 'out-and-back', 'point-to-point', 'unknown')),
  trail_id uuid references public.trails (id) on delete set null,
  distance_m numeric(9, 2) not null check (distance_m between 100 and 500000),
  gain_m numeric(8, 2) check (gain_m between 0 and 15000),
  -- The pace the club usually takes it at. Not how hard it is.
  pace text check (pace in ('social', 'steady', 'vigorous')),
  -- Empty: nobody has said yet.
  terrain text[] not null default '{}' check (terrain <@ array['paved', 'smooth', 'rocky', 'roots', 'steep', 'crossings', 'scramble', 'exposed']),
  warnings text not null default '' check (char_length(warnings) <= 400),
  made_from text not null check (made_from in ('catalog', 'typed', 'file')),
  revision integer not null default 1,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, club_id)
);
create index if not exists club_routes_library on public.club_routes (club_id, status, lower(name), id);
create index if not exists club_routes_trail on public.club_routes (trail_id);
create index if not exists club_routes_by on public.club_routes (created_by);

-- What leaders have seen there, with the day they saw it. Shown to members without a name.
create table if not exists public.club_route_notes (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  route_id uuid not null,
  body text not null check (char_length(body) between 2 and 400),
  seen_on date not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (route_id, club_id) references public.club_routes (id, club_id) on delete cascade
);
create index if not exists club_route_notes_route on public.club_route_notes (route_id, club_id, seen_on desc);
create index if not exists club_route_notes_by on public.club_route_notes (created_by);

create table if not exists public.club_route_saves (
  club_id uuid not null,
  route_id uuid not null,
  user_id uuid not null,
  saved_at timestamptz not null default now(),
  primary key (user_id, route_id),
  foreign key (route_id, club_id) references public.club_routes (id, club_id) on delete cascade,
  foreign key (club_id, user_id) references public.club_people (club_id, user_id) on delete cascade
);
create index if not exists club_route_saves_route on public.club_route_saves (route_id, club_id);
create index if not exists club_route_saves_person on public.club_route_saves (club_id, user_id);

-- Someone's own search, or one the club's leaders made for everyone.
create table if not exists public.hike_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete cascade,
  club_id uuid references public.clubs (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  wants jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  check ((user_id is null) <> (club_id is null))
);
create index if not exists hike_searches_user on public.hike_searches (user_id);
create index if not exists hike_searches_club on public.hike_searches (club_id);

create table if not exists public.hike_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  wants jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.club_shortlists (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  note text not null default '' check (char_length(note) <= 400),
  shared boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (id, club_id)
);
create index if not exists club_shortlists_club on public.club_shortlists (club_id, updated_at desc);
create index if not exists club_shortlists_by on public.club_shortlists (created_by);
create table if not exists public.club_shortlist_routes (
  shortlist_id uuid not null,
  club_id uuid not null,
  route_id uuid not null,
  place smallint not null check (place between 1 and 5),
  primary key (shortlist_id, route_id),
  foreign key (shortlist_id, club_id) references public.club_shortlists (id, club_id) on delete cascade,
  foreign key (route_id, club_id) references public.club_routes (id, club_id) on delete cascade
);
create index if not exists club_shortlist_routes_route on public.club_shortlist_routes (route_id, club_id);
create index if not exists club_shortlist_routes_list on public.club_shortlist_routes (shortlist_id, club_id);

create table if not exists public.club_hikes (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'published', 'closed', 'cancelled')),
  version integer not null default 1,
  title text not null check (char_length(title) between 2 and 80),
  -- The day where the club is.
  hike_on date not null check (hike_on between '1980-01-01' and '2200-01-01'),
  pace text check (pace in ('social', 'steady', 'vigorous')),
  route_id uuid not null,
  -- Copied from the route, so changing the route later never changes this hike.
  route_revision integer not null,
  route_name text not null,
  area text not null,
  shape text not null,
  distance_m numeric(9, 2) not null check (distance_m between 100 and 500000),
  gain_m numeric(8, 2) check (gain_m between 0 and 15000),
  terrain text[] not null,
  warnings text not null check (char_length(warnings) <= 400),
  note text not null default '' check (char_length(note) <= 600),
  noted_on date,
  signup_url text check (char_length(signup_url) <= 500 and signup_url ~ '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,24}(:443)?([/?#][^\s<>"''\\]*)?$'),
  -- What the leader confirmed on the way back.
  done_distance_m numeric(9, 2) check (done_distance_m between 100 and 500000),
  done_gain_m numeric(8, 2) check (done_gain_m between 0 and 15000),
  -- The route actually walked: the planned one, another of the club's, or null for neither.
  done_route_id uuid,
  variation text not null default '' check (char_length(variation) <= 200),
  closed_at timestamptz,
  -- Set when a correction could change someone's answer.
  corrected_at timestamptz,
  correction text not null default '' check (char_length(correction) <= 200),
  -- again_counted: its answers have been part of a route's published "would
  -- repeat". If the route is changed after that, again_off stops them counting
  -- for any route, for good: moving a hike between routes can't regroup answers.
  again_counted boolean not null default false,
  again_off boolean not null default false,
  led_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, club_id),
  foreign key (route_id, club_id) references public.club_routes (id, club_id),
  foreign key (done_route_id, club_id) references public.club_routes (id, club_id),
  check (status <> 'closed' or (closed_at is not null and done_distance_m is not null))
);
create index if not exists club_hikes_when on public.club_hikes (club_id, status, hike_on desc, id);
create index if not exists club_hikes_route on public.club_hikes (route_id, club_id);
create index if not exists club_hikes_done_route on public.club_hikes (done_route_id, club_id);
create index if not exists club_hikes_led_by on public.club_hikes (led_by);

create table if not exists public.club_answers (
  hike_id uuid not null,
  club_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  attended text not null check (attended in ('full', 'partial', 'skipped')),
  partial_m numeric(9, 2) check (partial_m between 1 and 500000),
  again text check (again in ('yes', 'maybe', 'no')),
  felt text check (felt in ('easier', 'right', 'harder')),
  reasons text[] not null default '{}' check (reasons <@ array['pace', 'footing', 'steep', 'crossings', 'conditions']),
  version integer not null default 1,
  answered_at timestamptz not null default now(),
  primary key (hike_id, user_id),
  foreign key (hike_id, club_id) references public.club_hikes (id, club_id) on delete cascade,
  check (partial_m is null or attended = 'partial'),
  check (again is null or attended = 'full'),
  check (felt is null or attended <> 'skipped')
);
create index if not exists club_answers_person on public.club_answers (user_id, club_id);
create index if not exists club_answers_hike on public.club_answers (hike_id, club_id);

-- A signed note to the leader who ran the hike. Nobody else can read it.
create table if not exists public.club_hike_notes (
  hike_id uuid not null,
  user_id uuid not null,
  body text not null check (char_length(body) between 1 and 500),
  sent_at timestamptz not null default now(),
  primary key (hike_id, user_id),
  foreign key (hike_id, user_id) references public.club_answers (hike_id, user_id) on delete cascade
);

-- What members see. took and felt are about a hike; again is about a route.
create table if not exists public.club_figures (
  id bigint generated always as identity primary key,
  club_id uuid not null references public.clubs (id) on delete cascade,
  kind text not null check (kind in ('took', 'felt', 'again')),
  about uuid not null,
  shown jsonb,
  hidden boolean not null default false,
  -- What was last worked out from people's answers, kept so a corrected distance
  -- can be applied without looking at anyone's answer again. Null: nothing to put back.
  kept jsonb,
  part_m numeric,
  release integer not null default 0,
  made_at timestamptz,
  looked_at timestamptz not null default '-infinity',
  unique (kind, about)
);
create index if not exists club_figures_club on public.club_figures (club_id);
-- Whose answers each release held, and only what they said themselves. Every
-- release is kept: a new one must differ from all of them by three people.
-- Empty once the answer is taken back.
create table if not exists public.club_figure_people (
  figure_id bigint not null references public.club_figures (id) on delete cascade,
  release integer not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  said text not null,
  primary key (figure_id, release, user_id)
);
create index if not exists club_figure_people_user on public.club_figure_people (user_id);

do $$
declare t text;
begin
  foreach t in array array['club_routes', 'club_route_notes', 'club_route_saves', 'hike_searches', 'hike_preferences', 'club_shortlists', 'club_shortlist_routes',
    'club_hikes', 'club_answers', 'club_hike_notes', 'club_figures', 'club_figure_people'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- What someone is looking for
-- {"levels": [0..4], "min_m", "max_m", "max_gain_m", "paces": [], "avoid": [],
--  "near": {"lon", "lat", "km", "label"}}. Anything left out isn't a limit.
-- ---------------------------------------------------------------------------
create or replace function apex_private.clean_wants(p jsonb, keep_place boolean)
returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare
  lo numeric := round((p ->> 'min_m')::numeric, 2);
  hi numeric := round((p ->> 'max_m')::numeric, 2);
  climb numeric := round((p ->> 'max_gain_m')::numeric, 2);
  lists jsonb := '{}';
  k text;
  ok text[];
begin
  if p is null or jsonb_typeof(p) <> 'object' then return '{}'; end if;
  if lo < 0 or hi <= 0 or lo > hi or hi > 500000 or climb < 0 or climb > 15000 then raise exception 'Check the distance and climb'; end if;
  foreach k in array array['levels', 'paces', 'avoid'] loop
    ok := case k when 'levels' then array['0', '1', '2', '3', '4'] when 'paces' then array['social', 'steady', 'vigorous']
      else array['paved', 'smooth', 'rocky', 'roots', 'steep', 'crossings', 'scramble', 'exposed'] end;
    if jsonb_typeof(p -> k) = 'array' then
      if exists (select 1 from jsonb_array_elements_text(p -> k) v where v <> all (ok)) then raise exception 'Check the search'; end if;
      if jsonb_array_length(p -> k) > 0 then lists := lists || jsonb_build_object(k, (select jsonb_agg(distinct v) from jsonb_array_elements(p -> k) v)); end if;
    end if;
  end loop;
  return jsonb_strip_nulls(jsonb_build_object('min_m', lo, 'max_m', hi, 'max_gain_m', climb)) || lists
    -- Somewhere to measure from is used for the search at hand and never saved.
    || case when keep_place and (p -> 'near' ->> 'lon')::float8 between -180 and 180 and (p -> 'near' ->> 'lat')::float8 between -90 and 90 and (p -> 'near' ->> 'km')::float8 between 1 and 500
      then jsonb_build_object('near', jsonb_build_object('lon', (p -> 'near' ->> 'lon')::float8, 'lat', (p -> 'near' ->> 'lat')::float8, 'km', (p -> 'near' ->> 'km')::float8)) else '{}' end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Figures
-- ---------------------------------------------------------------------------
-- Monday, midnight, where the club is.
create or replace function apex_private.last_release(tz text, at timestamptz default now())
returns timestamptz
language sql stable set search_path = ''
as $$ select date_trunc('week', at at time zone tz) at time zone tz $$;

-- Counts that don't single anyone out. Under five people: nothing. Otherwise
-- answers that three or more gave are counted, and a last one or two people are
-- never left as the difference.
create or replace function apex_private.careful(counts jsonb)
returns jsonb
language sql immutable set search_path = ''
as $$
  with c as (select key, value::integer as n from jsonb_each_text(counts)),
  s as (select coalesce(sum(n), 0)::integer as total, coalesce(sum(n) filter (where n >= 3), 0)::integer as told, count(*) filter (where n >= 3) as groups from c)
  select case
    when s.total < 5 then null
    when s.groups = 1 and s.total - s.told <= 2 then jsonb_build_object('n', s.total, 'most', (select key from c where n >= 3))
    when s.groups = 0 or s.total - s.told between 1 and 2 then jsonb_build_object('n', s.total, 'mixed', true)
    else jsonb_build_object('n', s.total, 'counts', (select jsonb_object_agg(key, n) from c where n >= 3), 'others', s.total - s.told) end
  from s
$$;

-- Answers that count: closed hikes, and people who are in the club now.
create or replace function apex_private.live_answers(c uuid)
returns table (hike_id uuid, user_id uuid, attended text, partial_m numeric, again text, felt text, answered_at timestamptz, hike_on date, done_m numeric, done_route uuid, closed_at timestamptz, said_m numeric, again_off boolean)
language sql stable security definer set search_path = ''
as $$
  select a.hike_id, a.user_id, a.attended, case when a.partial_m <= h.done_distance_m then a.partial_m end, a.again, a.felt, a.answered_at, h.hike_on, h.done_distance_m, h.done_route_id, h.closed_at, a.partial_m, h.again_off
  from public.club_answers a
  join public.club_hikes h on h.id = a.hike_id and h.status = 'closed'
  join public.club_people p on p.club_id = a.club_id and p.user_id = a.user_id and p.state = 'approved'
  where a.club_id = c
$$;

-- The full sums, for tests and for working out what may be shown. Never sent to anyone.
create or replace function apex_private.hike_sums(h uuid)
returns table (full_people integer, partial_people integer, skipped integer, participant_m numeric)
language sql stable security definer set search_path = ''
as $$
  select count(*) filter (where a.attended = 'full')::integer, count(*) filter (where a.attended = 'partial')::integer, count(*) filter (where a.attended = 'skipped')::integer,
    coalesce(sum(case a.attended when 'full' then a.done_m when 'partial' then a.partial_m end), 0)
  from public.club_hikes x cross join lateral apex_private.live_answers(x.club_id) a where x.id = h and a.hike_id = h
$$;

-- Each person's latest word on a route: the last outing on it they did all of.
-- In the order outings were first closed, which no correction can change.
create or replace function apex_private.route_again(c uuid, r uuid)
returns table (user_id uuid, again text, closed_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select distinct on (a.user_id) a.user_id, a.again, a.closed_at from apex_private.live_answers(c) a
  where a.done_route = r and not a.again_off and a.attended = 'full' and a.again is not null
  order by a.user_id, a.closed_at desc, a.hike_id
$$;

-- One at a time for a club's figures. Taken before any outing's row is locked.
create or replace function apex_private.hold_figures(c uuid)
returns void
language sql security definer set search_path = ''
as $$ select pg_advisory_xact_lock(hashtext('figures:' || c::text)) $$;

-- Publishes what's due for one club. At most once a week for each figure.
-- Only members' own answers can bring out new ones. Nothing a leader can edit is
-- part of the comparison, or a correction could be used to single out one answer.
create or replace function apex_private.publish_figures(c uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  due timestamptz;
  f record;
  now_said jsonb;
  different integer;
  people integer;
  result jsonb;
  far numeric;
  parts numeric;
begin
  select apex_private.last_release(k.time_zone) into due from public.clubs k where k.id = c;
  if not exists (
    select 1 from public.club_hikes h where h.club_id = c and h.status = 'closed' and h.closed_at < due
      and (select count(*) from public.club_figures g where g.looked_at >= due and ((g.kind in ('took', 'felt') and g.about = h.id) or (g.kind = 'again' and g.about = h.done_route_id)))
        < case when h.done_route_id is null then 2 else 3 end) then return; end if;
  -- Someone else is already at it: they'll see the same thing next time.
  if not pg_try_advisory_xact_lock(hashtext('figures:' || c::text)) then return; end if;
  insert into public.club_figures (club_id, kind, about)
  select distinct c, x.kind, x.about from public.club_hikes h
  cross join lateral (values ('took', h.id), ('felt', h.id), ('again', h.done_route_id)) x(kind, about)
  where h.club_id = c and h.status = 'closed' and h.closed_at < due and x.about is not null
  on conflict (kind, about) do nothing;

  for f in select * from public.club_figures g where g.club_id = c and g.looked_at < due loop
    now_said := null; far := null; parts := null;
    if f.kind = 'again' then
      select jsonb_object_agg(r.user_id, r.again) into now_said from apex_private.route_again(c, f.about) r where r.closed_at < due;
    elsif f.kind = 'felt' then
      select jsonb_object_agg(a.user_id, a.felt) into now_said from apex_private.live_answers(c) a where a.hike_id = f.about and a.felt is not null and a.closed_at < due;
    else
      select jsonb_object_agg(a.user_id, concat_ws(':', a.attended, case a.attended when 'partial' then a.said_m end)) into now_said
      from apex_private.live_answers(c) a where a.hike_id = f.about and a.attended <> 'skipped' and a.closed_at < due;
    end if;
    now_said := coalesce(now_said, '{}');
    select count(*) into people from jsonb_object_keys(now_said);
    -- The fewest people it differs by, against every release so far.
    select min(d.n) into different from generate_series(1, f.release) v(release) cross join lateral (
      select count(*) as n from (select key, value from jsonb_each_text(now_said)) n
      full join (select p.user_id::text as key, p.said as value from public.club_figure_people p where p.figure_id = f.id and p.release = v.release) o on o.key = n.key
      where o.value is distinct from n.value) d;
    -- Nothing published yet: five people are enough. After that, three answers must differ.
    if (f.release = 0 and people >= 5) or (f.release > 0 and different >= 3) then
      if people < 5 then result := null;
      elsif f.kind = 'took' then
        -- Part-way miles are added up only for three or more people, and only
        -- while every one of them still fits the distance the leader gave.
        select jsonb_build_object('people', people) || case when w.part = 0 or (w.part >= 3 and w.whole >= 3) then jsonb_build_object('full', w.whole, 'part', w.part) else '{}' end,
          case when w.part = 0 or (w.part >= 3 and w.whole >= 3 and w.told = w.fits and (w.told = 0 or w.told >= 3)) then w.m end into result, parts
        from (select count(*) filter (where a.attended = 'full') as whole, count(*) filter (where a.attended = 'partial') as part,
            count(*) filter (where a.attended = 'partial' and a.said_m is not null) as told, count(*) filter (where a.attended = 'partial' and a.partial_m is not null) as fits,
            coalesce(sum(a.said_m) filter (where a.attended = 'partial'), 0) as m
          from apex_private.live_answers(c) a where a.hike_id = f.about and now_said ? a.user_id::text) w;
      else
        result := apex_private.careful((select jsonb_object_agg(x.value, x.n) from (select v.value, count(*) as n from jsonb_each_text(now_said) v group by 1) x));
      end if;
      insert into public.club_figure_people (figure_id, release, user_id, said) select f.id, f.release + 1, v.key::uuid, v.value from jsonb_each_text(now_said) v;
      if f.kind = 'again' then update public.club_hikes h set again_counted = true where h.club_id = c and h.done_route_id = f.about and h.status = 'closed' and h.closed_at < due and not h.again_counted and not h.again_off; end if;
      update public.club_figures g set kept = result, part_m = parts, hidden = false, shown = null, release = g.release + 1, made_at = now() where g.id = f.id;
    end if;
    -- What was last released goes up, at the distance the leader has confirmed by now.
    if f.kind = 'took' then select h.done_distance_m into far from public.club_hikes h where h.id = f.about; end if;
    update public.club_figures g set looked_at = now(),
      shown = case when g.kept is null then g.shown when g.kept ? 'full' and g.part_m is not null then g.kept || jsonb_build_object('participant_m', (g.kept ->> 'full')::integer * far + g.part_m) else g.kept end,
      hidden = g.hidden and g.kept is null
    where g.id = f.id;
  end loop;
end;
$$;

-- Takes down what this person is part of: about one hike and its route, or everything in the club.
create or replace function apex_private.hide_figures(c uuid, person uuid, h uuid default null)
returns void
language sql security definer set search_path = ''
as $$
  update public.club_figures g set shown = null, kept = null, hidden = true
  where g.club_id = c and exists (select 1 from public.club_figure_people p where p.figure_id = g.id and p.user_id = person)
    and (h is null or g.about = h or (g.kind = 'again' and g.about = (select x.done_route_id from public.club_hikes x where x.id = h)))
$$;

create or replace function apex_private.answer_gone()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform apex_private.hide_figures(old.club_id, old.user_id, old.hike_id);
  -- That they answered stays, so the next figures can't give them away. What they said goes.
  update public.club_figure_people p set said = '' from public.club_figures g where g.id = p.figure_id and p.user_id = old.user_id
    and (g.about = old.hike_id or (g.kind = 'again' and g.about = (select x.done_route_id from public.club_hikes x where x.id = old.hike_id)));
  return null;
end;
$$;
drop trigger if exists club_answers_gone on public.club_answers;
create trigger club_answers_gone after delete on public.club_answers for each row execute function apex_private.answer_gone();

-- Deleting an account empties these rows first or last; either way the figure goes.
create or replace function apex_private.figure_person_gone()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles p where p.id = old.user_id) then
    update public.club_figures g set shown = null, kept = null, hidden = true where g.id = old.figure_id;
  end if;
  return null;
end;
$$;
drop trigger if exists club_figure_person_gone on public.club_figure_people;
create trigger club_figure_person_gone after delete on public.club_figure_people for each row execute function apex_private.figure_person_gone();

-- Out of the club: their figures come down and their saved routes go. Their
-- answers stay theirs to read and delete, and count for nothing.
create or replace function apex_private.person_out()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform apex_private.hide_figures(old.club_id, old.user_id);
  delete from public.club_route_saves s where s.club_id = old.club_id and s.user_id = old.user_id;
  return null;
end;
$$;
drop trigger if exists club_people_out on public.club_people;
create trigger club_people_out after update of state on public.club_people for each row when (old.state = 'approved' and new.state <> 'approved') execute function apex_private.person_out();

-- ---------------------------------------------------------------------------
-- Routes
-- ---------------------------------------------------------------------------
-- A route as a member sees it. The trail is named only while it's in the public catalog.
create or replace function apex_private.route_json(r public.club_routes)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', r.id, 'status', r.status, 'name', r.name, 'area', r.area, 'shape', r.shape, 'distance_m', r.distance_m, 'gain_m', r.gain_m,
    'level', apex_private.effort_level(r.distance_m::float8, r.gain_m::float8), 'pace', r.pace, 'terrain', to_jsonb(r.terrain), 'warnings', r.warnings, 'revision', r.revision, 'updated_at', r.updated_at,
    'trail', (select jsonb_build_object('id', t.id, 'name', t.name) from public.trails t where t.id = r.trail_id and t.source = 'catalog'),
    'led', (select count(*) from public.club_hikes h where h.club_id = r.club_id and h.status = 'closed' and h.done_route_id = r.id),
    'last_led', (select max(h.hike_on) from public.club_hikes h where h.club_id = r.club_id and h.status = 'closed' and h.done_route_id = r.id),
    'again', (select g.shown from public.club_figures g where g.kind = 'again' and g.about = r.id and not g.hidden),
    'seen', (select jsonb_build_object('body', n.body, 'seen_on', n.seen_on) from public.club_route_notes n where n.route_id = r.id order by n.seen_on desc, n.created_at desc limit 1),
    'saved', exists (select 1 from public.club_route_saves s where s.route_id = r.id and s.user_id = auth.uid()))
$$;

-- New when p_route is null. p_revision is the one the editor was looking at.
create or replace function public.save_club_route(p_club uuid, p jsonb, p_route uuid default null, p_revision integer default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  r public.club_routes%rowtype;
  new_id uuid;
begin
  perform apex_private.need_level(p_club, 2);
  perform apex_private.hit('club_plan');
  r.name := apex_private.one_line(p ->> 'name', 80);
  r.area := apex_private.one_line(p ->> 'area', 80);
  r.shape := coalesce(p ->> 'shape', 'unknown');
  r.distance_m := round((p ->> 'distance_m')::numeric, 2);
  r.gain_m := round((p ->> 'gain_m')::numeric, 2);
  r.pace := nullif(p ->> 'pace', '');
  r.terrain := array(select distinct v from jsonb_array_elements_text(case when jsonb_typeof(p -> 'terrain') = 'array' then p -> 'terrain' else '[]' end) v order by v);
  r.warnings := apex_private.some_lines(p ->> 'warnings', 400);
  r.trail_id := apex_private.catalog_trail((p ->> 'trail_id')::uuid);
  r.status := case when p ->> 'status' in ('draft', 'shared', 'retired') then p ->> 'status' else 'draft' end;
  r.made_from := case when p ->> 'made_from' in ('catalog', 'file') then p ->> 'made_from' else 'typed' end;
  if char_length(r.name) < 2 then raise exception 'Give the route a name'; end if;
  if r.distance_m is null or r.distance_m not between 100 and 500000 then raise exception 'Check the distance'; end if;
  if r.gain_m not between 0 and least(15000, r.distance_m * 0.6) then raise exception 'Check the climb'; end if;
  if p_route is null then
    if (select count(*) from public.club_routes x where x.club_id = p_club) >= 2000 then raise exception 'That''s 2,000 routes, the most a club can hold'; end if;
    insert into public.club_routes (club_id, status, name, area, shape, trail_id, distance_m, gain_m, pace, terrain, warnings, made_from, created_by)
    values (p_club, r.status, r.name, r.area, r.shape, r.trail_id, r.distance_m, r.gain_m, r.pace, r.terrain, r.warnings, r.made_from, auth.uid()) returning id into new_id;
    return new_id;
  end if;
  update public.club_routes x set status = r.status, name = r.name, area = r.area, shape = r.shape, trail_id = r.trail_id, distance_m = r.distance_m, gain_m = r.gain_m,
    pace = r.pace, terrain = r.terrain, warnings = r.warnings, revision = x.revision + 1, updated_at = now()
  where x.id = p_route and x.club_id = p_club and x.revision = p_revision;
  if not found then
    if exists (select 1 from public.club_routes x where x.id = p_route and x.club_id = p_club) then raise exception 'Another leader changed this since you opened it. Reload and try again'; end if;
    raise exception 'Nothing here, or you can''t open it';
  end if;
  return p_route;
end;
$$;

create or replace function public.club_route(p_route uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.club_routes%rowtype;
  mine integer;
begin
  select * into r from public.club_routes x where x.id = p_route;
  mine := apex_private.club_level(r.club_id);
  if mine = 0 or (r.status = 'draft' and mine < 2) then return null; end if;
  perform apex_private.publish_figures(r.club_id);
  return apex_private.route_json(r) || jsonb_build_object(
    'club', (select jsonb_build_object('id', k.id, 'slug', k.slug, 'name', k.name) from public.clubs k where k.id = r.club_id), 'leads', mine >= 2,
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'seen_on', n.seen_on, 'mine', n.created_by = auth.uid()) order by n.seen_on desc, n.created_at desc)
      from (select * from public.club_route_notes y where y.route_id = r.id order by y.seen_on desc limit 20) n), '[]'),
    'hikes', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'title', h.title, 'hike_on', h.hike_on, 'status', h.status) order by h.hike_on desc)
      from (select * from public.club_hikes y where y.club_id = r.club_id and y.status in ('published', 'closed') and coalesce(y.done_route_id, y.route_id) = r.id order by y.hike_on desc limit 10) h), '[]'));
end;
$$;

create or replace function public.add_route_note(p_route uuid, p_body text, p_seen_on date)
returns void
language plpgsql security definer set search_path = ''
as $$
declare c uuid := (select r.club_id from public.club_routes r where r.id = p_route);
begin
  perform apex_private.need_level(c, 2);
  perform apex_private.hit('club_plan');
  if p_seen_on is null or p_seen_on > current_date + 1 or p_seen_on < current_date - 3650 then raise exception 'Pick the day you saw it'; end if;
  if char_length(apex_private.some_lines(p_body, 400)) < 2 then raise exception 'Write what you saw'; end if;
  insert into public.club_route_notes (club_id, route_id, body, seen_on, created_by) values (c, p_route, apex_private.some_lines(p_body, 400), p_seen_on, auth.uid());
end;
$$;

-- Any leader can take a note down.
create or replace function public.delete_route_note(p_note uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform apex_private.need_level((select n.club_id from public.club_route_notes n where n.id = p_note), 2);
  delete from public.club_route_notes n where n.id = p_note;
end;
$$;

create or replace function public.save_route_for_me(p_route uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare r public.club_routes%rowtype;
begin
  if p_on is not true then delete from public.club_route_saves s where s.route_id = p_route and s.user_id = auth.uid(); return; end if;
  select * into r from public.club_routes x where x.id = p_route;
  perform apex_private.need_level(r.club_id, case when r.status = 'draft' then 2 else 1 end);
  insert into public.club_route_saves (club_id, route_id, user_id) values (r.club_id, p_route, auth.uid()) on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Club hikes
-- ---------------------------------------------------------------------------
-- Draft or published. p: {"title", "hike_on", "pace", "route_id", "note",
-- "signup_url", "warnings"}; "route" instead of "route_id" adds the route too.
create or replace function public.save_club_hike(p_club uuid, p jsonb, p_hike uuid default null, p_version integer default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.club_routes%rowtype;
  h public.club_hikes%rowtype;
  link text := nullif(btrim(coalesce(p ->> 'signup_url', '')), '');
  said text := apex_private.some_lines(p ->> 'note', 600);
  named text := apex_private.one_line(p ->> 'title', 80);
  today date := (select (now() at time zone k.time_zone)::date from public.clubs k where k.id = p_club);
begin
  perform apex_private.need_level(p_club, 2);
  perform apex_private.hit('club_plan');
  if (p ->> 'hike_on')::date is null then raise exception 'Pick the day'; end if;
  if (p ->> 'hike_on')::date > today + 730 or (p ->> 'hike_on')::date < '1980-01-01' then raise exception 'Check the day'; end if;
  if link is not null then
    -- The host in lower case; nothing but a plain https address of a real site.
    if link !~* '^https://' then raise exception 'The signup link has to be a full address that starts with https://'; end if;
    link := 'https://' || lower(split_part(regexp_replace(substr(link, 9), '[/?#].*$', ''), '/', 1)) || substr(link, 9 + char_length(regexp_replace(substr(link, 9), '[/?#].*$', '')));
    if link !~ '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,24}(:443)?([/?#][^\s<>"''\\]*)?$' or char_length(link) > 500 then raise exception 'The signup link has to be a full address that starts with https://'; end if;
  end if;
  select * into r from public.club_routes x
  where x.club_id = p_club and x.id = case when jsonb_typeof(p -> 'route') = 'object' then public.save_club_route(p_club, p -> 'route') else (p ->> 'route_id')::uuid end;
  if r.id is null then raise exception 'Pick a route'; end if;
  if char_length(named) < 2 then named := r.name; end if;
  if p_hike is null then
    insert into public.club_hikes (club_id, title, hike_on, pace, route_id, route_revision, route_name, area, shape, distance_m, gain_m, terrain, warnings, note, noted_on, signup_url, led_by)
    values (p_club, named, (p ->> 'hike_on')::date, coalesce(nullif(p ->> 'pace', ''), r.pace), r.id, r.revision, r.name, r.area, r.shape, r.distance_m, r.gain_m, r.terrain,
      case when p ? 'warnings' then apex_private.some_lines(p ->> 'warnings', 400) else r.warnings end, said, case when said <> '' then today end, link, auth.uid())
    returning * into h;
  else
    update public.club_hikes x set title = named, hike_on = (p ->> 'hike_on')::date, pace = coalesce(nullif(p ->> 'pace', ''), r.pace), route_id = r.id, route_revision = r.revision, route_name = r.name,
      area = r.area, shape = r.shape, distance_m = r.distance_m, gain_m = r.gain_m, terrain = r.terrain, warnings = case when p ? 'warnings' then apex_private.some_lines(p ->> 'warnings', 400) else r.warnings end,
      noted_on = case when said = '' then null when said = x.note then x.noted_on else today end, note = said, signup_url = link, version = x.version + 1
    where x.id = p_hike and x.club_id = p_club and x.version = p_version and x.status in ('draft', 'published') returning * into h;
    if h.id is null then raise exception 'This outing changed since you opened it. Reload and try again'; end if;
  end if;
  return jsonb_build_object('id', h.id, 'version', h.version);
end;
$$;

create or replace function public.publish_club_hike(p_hike uuid, p_version integer)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare h public.club_hikes%rowtype;
begin
  perform apex_private.need_level((select x.club_id from public.club_hikes x where x.id = p_hike), 2);
  update public.club_hikes x set status = 'published', version = x.version + 1 where x.id = p_hike and x.status = 'draft' and x.version = p_version returning * into h;
  if h.id is null then raise exception 'This outing changed since you opened it. Reload and try again'; end if;
  -- Members can open its route, so a draft route comes along.
  update public.club_routes r set status = 'shared' where r.id = h.route_id and r.status = 'draft';
  return h.version;
end;
$$;

-- Back from the hike, or putting right one that was closed.
-- p: {"as_planned": true} or {"distance_m", "gain_m", "route_id", "variation"};
-- a correction can also send "hike_on" and "correction", what changed.
create or replace function public.close_club_hike(p_hike uuid, p_version integer, p jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  h public.club_hikes%rowtype;
  planned boolean := coalesce((p ->> 'as_planned')::boolean, false);
  m numeric;
  up numeric;
  walked uuid;
  day date;
  fixing boolean;
  matters boolean;
  moved boolean;
begin
  perform apex_private.need_level((select x.club_id from public.club_hikes x where x.id = p_hike), 2);
  perform apex_private.hit('club_plan');
  perform apex_private.hold_figures((select x.club_id from public.club_hikes x where x.id = p_hike));
  select * into h from public.club_hikes x where x.id = p_hike for update;
  if h.version <> p_version or h.status = 'cancelled' then raise exception 'This outing changed since you opened it. Reload and try again'; end if;
  fixing := h.status = 'closed';
  day := case when fixing and p ? 'hike_on' then (p ->> 'hike_on')::date else h.hike_on end;
  if day is null or day > (select (now() at time zone k.time_zone)::date from public.clubs k where k.id = h.club_id) then raise exception 'You can close an outing on the day it happens, or after'; end if;
  m := case when planned then h.distance_m else round((p ->> 'distance_m')::numeric, 2) end;
  up := case when planned then h.gain_m else round((p ->> 'gain_m')::numeric, 2) end;
  walked := case when planned then h.route_id else (select r.id from public.club_routes r where r.id = (p ->> 'route_id')::uuid and r.club_id = h.club_id) end;
  if m is null or m not between 100 and 500000 then raise exception 'Check the distance'; end if;
  if up not between 0 and least(15000, m * 0.6) then raise exception 'Check the climb'; end if;
  matters := fixing and (walked is distinct from h.done_route_id or abs(m - h.done_distance_m) > h.done_distance_m * 0.01 or day <> h.hike_on);
  if matters and char_length(apex_private.one_line(p ->> 'correction', 200)) < 2 then raise exception 'Say what you changed, so members can check their answers'; end if;
  moved := fixing and h.again_counted and walked is distinct from h.done_route_id;
  if moved then update public.club_figures g set kept = null where g.kind = 'again' and g.about = h.done_route_id; end if;
  if matters then
    -- Worked out from the old facts, so they come down until the next release.
    update public.club_figures g set shown = null, hidden = true where (g.kind in ('took', 'felt') and g.about = h.id) or (g.kind = 'again' and g.about in (h.done_route_id, walked));
  end if;
  update public.club_hikes x set status = 'closed', version = x.version + 1, hike_on = day, done_distance_m = m, done_gain_m = up, done_route_id = walked, again_off = x.again_off or moved,
    variation = case when planned then '' else apex_private.one_line(p ->> 'variation', 200) end, closed_at = coalesce(x.closed_at, now()),
    corrected_at = case when matters then now() else x.corrected_at end, correction = case when matters then apex_private.one_line(p ->> 'correction', 200) else x.correction end
  where x.id = p_hike returning * into h;
  update public.club_routes r set status = 'shared' where r.id in (h.route_id, h.done_route_id) and r.status = 'draft';
  return h.version;
end;
$$;

-- It didn't happen, or won't. A draft is deleted; nobody has seen it.
create or replace function public.cancel_club_hike(p_hike uuid, p_version integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare h public.club_hikes%rowtype;
begin
  perform apex_private.need_level((select x.club_id from public.club_hikes x where x.id = p_hike), 2);
  perform apex_private.hold_figures((select x.club_id from public.club_hikes x where x.id = p_hike));
  select * into h from public.club_hikes x where x.id = p_hike for update;
  if h.version <> p_version or h.status = 'cancelled' then raise exception 'This outing changed since you opened it. Reload and try again'; end if;
  if h.status = 'draft' then delete from public.club_hikes x where x.id = p_hike; return; end if;
  update public.club_figures g set shown = null, kept = null, hidden = true where (g.kind in ('took', 'felt') and g.about = h.id) or (g.kind = 'again' and g.about = h.done_route_id);
  update public.club_hikes x set status = 'cancelled', version = x.version + 1 where x.id = p_hike;
end;
$$;

create or replace function apex_private.hike_json(h public.club_hikes)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', h.id, 'status', h.status, 'version', h.version, 'title', h.title, 'hike_on', h.hike_on, 'pace', h.pace, 'route_id', h.route_id, 'route_name', h.route_name, 'area', h.area,
    'shape', h.shape, 'distance_m', h.distance_m, 'gain_m', h.gain_m, 'level', apex_private.effort_level(h.distance_m::float8, h.gain_m::float8), 'terrain', to_jsonb(h.terrain), 'warnings', h.warnings,
    'note', h.note, 'noted_on', h.noted_on, 'signup_url', h.signup_url,
    'done', case when h.status = 'closed' then jsonb_build_object('distance_m', h.done_distance_m, 'gain_m', h.done_gain_m, 'as_planned', h.done_route_id is not distinct from h.route_id and h.done_distance_m = h.distance_m,
      'route', (select jsonb_build_object('id', r.id, 'name', r.name) from public.club_routes r where r.id = h.done_route_id), 'variation', h.variation, 'corrected_at', h.corrected_at, 'correction', h.correction) end,
    'answer', (select jsonb_build_object('attended', a.attended, 'partial_m', a.partial_m, 'again', a.again, 'felt', a.felt, 'reasons', to_jsonb(a.reasons), 'version', a.version,
        -- The leader changed something after they answered.
        'check', coalesce(a.answered_at < h.corrected_at, false), 'note', (select n.body from public.club_hike_notes n where n.hike_id = h.id and n.user_id = a.user_id))
      from public.club_answers a where a.hike_id = h.id and a.user_id = auth.uid()))
$$;

create or replace function public.club_hike(p_hike uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  h public.club_hikes%rowtype;
  mine integer;
begin
  select * into h from public.club_hikes x where x.id = p_hike;
  mine := apex_private.club_level(h.club_id);
  if mine = 0 or (h.status = 'draft' and mine < 2) then return null; end if;
  perform apex_private.publish_figures(h.club_id);
  return apex_private.hike_json(h) || jsonb_build_object('leads', mine >= 2,
    'club', (select jsonb_build_object('id', k.id, 'slug', k.slug, 'name', k.name, 'today', (now() at time zone k.time_zone)::date) from public.clubs k where k.id = h.club_id),
    'took', (select g.shown from public.club_figures g where g.kind = 'took' and g.about = h.id and not g.hidden),
    'felt', (select g.shown from public.club_figures g where g.kind = 'felt' and g.about = h.id and not g.hidden),
    -- Signed notes, for the leader who ran it and still leads. Not from people they've blocked, or who blocked them.
    'notes', case when h.led_by = auth.uid() and mine >= 2 then coalesce((
      select jsonb_agg(jsonb_build_object('person', f.id, 'name', f.display_name, 'body', n.body, 'sent_at', n.sent_at) order by n.sent_at)
      from public.club_hike_notes n join public.profiles f on f.id = n.user_id join public.club_people p on p.club_id = h.club_id and p.user_id = n.user_id and p.state = 'approved'
      where n.hike_id = h.id and not apex_private.blocked_between(auth.uid(), n.user_id)), '[]') end);
end;
$$;

-- kind: coming | done | drafts | off. Newest first, except what's coming.
create or replace function public.club_hikes_list(p_club uuid, p_kind text default 'done', p_offset integer default 0)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with x as (
    select h from public.club_hikes h where h.club_id = p_club and apex_private.club_level(p_club) >= case when p_kind = 'drafts' then 2 else 1 end
      and h.status = case p_kind when 'coming' then 'published' when 'done' then 'closed' when 'drafts' then 'draft' when 'off' then 'cancelled' end
    order by case when p_kind = 'coming' then (h).hike_on end, (h).hike_on desc, (h).id limit 31 offset greatest(coalesce(p_offset, 0), 0)
  )
  select case when apex_private.club_level(p_club) >= 1 then jsonb_build_object('hikes', coalesce((select jsonb_agg(apex_private.hike_json(x.h)) from (select * from x limit 30) x), '[]'), 'more', (select count(*) > 30 from x)) end
$$;

-- ---------------------------------------------------------------------------
-- Answers
-- ---------------------------------------------------------------------------
-- p: {"attended", "partial_m", "again", "felt", "reasons", "note"}. p_version is
-- the answer being changed, or null for a first one: two devices can't silently
-- write over each other.
create or replace function public.answer_club_hike(p_hike uuid, p_version integer, p jsonb)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  h public.club_hikes%rowtype;
  was public.club_answers%rowtype;
  a public.club_answers%rowtype;
  said text := apex_private.some_lines(p ->> 'note', 500);
begin
  perform apex_private.need_level((select x.club_id from public.club_hikes x where x.id = p_hike), 1);
  perform apex_private.hit('club_answer');
  -- Holds off a correction until this is in.
  select * into h from public.club_hikes x where x.id = p_hike for share;
  if h.status <> 'closed' then raise exception 'You can answer once the leader has closed the outing'; end if;
  a.attended := p ->> 'attended';
  if a.attended is null or a.attended not in ('full', 'partial', 'skipped') then raise exception 'Say whether you went'; end if;
  a.partial_m := case when a.attended = 'partial' then round((p ->> 'partial_m')::numeric, 2) end;
  if a.partial_m <= 0 or a.partial_m > h.done_distance_m then raise exception 'That''s further than the outing went'; end if;
  a.again := case when a.attended = 'full' then nullif(p ->> 'again', '') end;
  a.felt := case when a.attended <> 'skipped' then nullif(p ->> 'felt', '') end;
  a.reasons := case when a.felt is null then '{}' else array(select distinct v from jsonb_array_elements_text(case when jsonb_typeof(p -> 'reasons') = 'array' then p -> 'reasons' else '[]' end) v order by v) end;
  select * into was from public.club_answers x where x.hike_id = p_hike and x.user_id = auth.uid() for update;
  if was.version is distinct from p_version then raise exception 'You already answered this on another device. Reload to see it'; end if;
  if was.hike_id is null then
    insert into public.club_answers (hike_id, club_id, user_id, attended, partial_m, again, felt, reasons) values (p_hike, h.club_id, auth.uid(), a.attended, a.partial_m, a.again, a.felt, a.reasons)
    on conflict (hike_id, user_id) do nothing returning version into a.version;
    if a.version is null then raise exception 'You already answered this on another device. Reload to see it'; end if;
  else
    update public.club_answers x set attended = a.attended, partial_m = a.partial_m, again = a.again, felt = a.felt, reasons = a.reasons, version = x.version + 1, answered_at = now()
    where x.hike_id = p_hike and x.user_id = auth.uid() returning x.version into a.version;
  end if;
  if said = '' then delete from public.club_hike_notes n where n.hike_id = p_hike and n.user_id = auth.uid();
  else
    insert into public.club_hike_notes as n (hike_id, user_id, body) values (p_hike, auth.uid(), said)
    on conflict (hike_id, user_id) do update set body = excluded.body, sent_at = now() where n.body <> excluded.body;
  end if;
  return a.version;
end;
$$;

-- Always allowed: after leaving, and while clubs are off.
create or replace function public.withdraw_answer(p_hike uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from public.club_answers a where a.hike_id = p_hike and a.user_id = auth.uid();
end;
$$;

-- The leader it was sent to can delete a note, and report the person through the app's own reports.
create or replace function public.remove_hike_note(p_hike uuid, p_person uuid, p_report boolean default false)
returns void
language plpgsql security definer set search_path = ''
as $$
declare was text;
begin
  perform apex_private.need_level((select h.club_id from public.club_hikes h where h.id = p_hike and h.led_by = auth.uid()), 2);
  delete from public.club_hike_notes n where n.hike_id = p_hike and n.user_id = p_person returning n.body into was;
  if was is null then return; end if;
  if p_report then perform public.report_content(p_person, 'harassment', 'Note to a hike leader: ' || was); end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Your own history and answers
-- ---------------------------------------------------------------------------
create or replace function public.my_answers(p_offset integer default 0)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(x.one), '[]') from (
    -- After leaving, someone still sees their own words, but nothing more of the club's.
    select jsonb_build_object('hike_id', h.id, 'hike_on', h.hike_on, 'attended', a.attended, 'partial_m', a.partial_m, 'again', a.again, 'felt', a.felt,
      'title', case when l.v >= 1 then h.title end, 'club', case when l.v >= 1 then k.name end, 'slug', case when l.v >= 1 then k.slug end) as one
    from public.club_answers a join public.club_hikes h on h.id = a.hike_id join public.clubs k on k.id = h.club_id
    cross join lateral (select apex_private.club_level(k.id) as v) l
    where a.user_id = auth.uid() order by h.hike_on desc, h.id limit 50 offset greatest(coalesce(p_offset, 0), 0)) x
$$;

-- Every hike of the caller's once: recorded or logged in Apex, imported, or
-- said they did with a club. An import that was ranked is its log. A club hike
-- gives way to their own hike from that day.
create or replace function public.my_history(p_limit integer default 50, p_offset integer default 0)
returns table (id uuid, source text, provider text, title text, hiked_on date, distance_m numeric, gain_m numeric, trail_id uuid, ranked boolean)
language sql stable security definer set search_path = public, extensions
as $$
  with logs as (
    select l.id, case when l.recorded_path is not null then 'recorded' else 'logged' end as source, null::text as provider, t.name as title, case when not l.date_unknown then (l.created_at at time zone 'UTC')::date end as hiked_on,
      coalesce(round(st_length(l.recorded_path)::numeric, 2), l.distance_km * 1000) as distance_m, l.elevation_gain_m::numeric as gain_m, t.id as trail_id,
      exists (select 1 from public.trail_rankings r where r.user_id = l.user_id and r.trail_id = l.trail_id) as ranked
    from public.hike_logs l join public.trails t on t.id = l.trail_id where l.user_id = auth.uid()
  ), imports as (
    select i.id, 'import', i.provider, i.title, i.hiked_on, i.distance_m, i.gain_m, apex_private.catalog_trail(i.trail_id), false from public.hike_imports i where i.user_id = auth.uid() and i.kind = 'hike' and i.log_id is null
  ), own as (select * from logs union all select * from imports), club as (
    select h.id, 'club', k.name, h.title, h.hike_on, case a.attended when 'full' then h.done_distance_m else a.partial_m end, case a.attended when 'full' then h.done_gain_m end, null::uuid, false
    from public.club_answers a join public.club_hikes h on h.id = a.hike_id and h.status = 'closed' join public.clubs k on k.id = h.club_id
    where a.user_id = auth.uid() and a.attended <> 'skipped' and apex_private.club_level(k.id) >= 1 and not exists (select 1 from own o where o.hiked_on between h.hike_on and h.hike_on + 1)
  )
  select * from (select * from own union all select * from club) x order by 5 desc nulls last, 1 limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0)
$$;

select apex_private.close_functions(array['clean_wants', 'last_release', 'careful', 'live_answers', 'hike_sums', 'route_again', 'hold_figures', 'publish_figures', 'hide_figures', 'answer_gone', 'figure_person_gone', 'person_out',
  'route_json', 'save_club_route', 'club_route', 'add_route_note', 'delete_route_note', 'save_route_for_me', 'save_club_hike', 'publish_club_hike', 'close_club_hike', 'cancel_club_hike', 'hike_json',
  'club_hike', 'club_hikes_list', 'answer_club_hike', 'withdraw_answer', 'remove_hike_note', 'my_answers', 'my_history']);
