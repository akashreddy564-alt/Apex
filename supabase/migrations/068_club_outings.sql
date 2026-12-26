-- 068: club hikes that members confirm (Apex Clubs, step 7).
--
-- An admin closes a hike the club has done: from their own measured hike, or
-- typed in. Members say "I was there" from a link, in a browser, without
-- having recorded anything.
--
-- The rules
--   One hike per person per club hike. Confirming twice changes nothing.
--   A measured hike wins. When someone's own recorded or imported hike from
--   that day counts in the club, their confirmation adds nothing to it. If
--   that hike goes away again, the confirmation counts again.
--   Confirmed is not measured. It counts as one hike and one trail, never as
--   distance or climb: nobody is given the leader's numbers.
--   Names follow what each person shares with the club (067). Everyone else
--   is a number.
--   Nothing is written to hike_logs, so phones, feeds, weekly boards and
--   alerts don't change.
--
-- The four numbers
--   club hikes       hikes the club ran
--   times            people times club hikes
--   route distance   each club hike's length once, however many came
--   member distance  what members measured themselves (067's totals)
--
-- What a leader's hike gives away: its day, distance, climb and, for a trail
-- everyone can look up, which one. Never the route, or a private trail's name.
--
-- Safe to run more than once. Needs 067. To take it out: drop trigger
-- hike_logs_reconfirm on hike_logs, drop function
-- apex_private.sync_club_confirmed(uuid, uuid), delete the club_hikes rows
-- without a log_id, run hikes_of and my_hikes from 066 again, then drop
-- the two tables.

insert into apex_private.rate_limits (action, max_count) values
  ('club_outing', 20), ('outing_confirm', 60)
on conflict (action) do nothing;

create table if not exists public.club_outings (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  -- The link. It also lets people into the club, like any invite.
  invite_id uuid not null unique references public.club_invites (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 80 and title !~ '[[:cntrl:]]'),
  -- A catalog trail, or null.
  trail_id uuid references public.trails (id) on delete set null,
  -- Where the club is. An overnight hike has the day it ended, as measured hikes do.
  hiked_on date not null check (hiked_on >= '1980-01-01'),
  km numeric(6, 1) check (km between 0.1 and 999),
  gain_m integer check (gain_m between 0 and 30000),
  -- Whether those two come from a leader's GPS, or were typed in.
  measured boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists club_outings_day on public.club_outings (club_id, hiked_on desc);

-- Not tied to membership: it stays in someone's own history when they leave.
-- The club stops seeing it, because everything below looks at members only.
create table if not exists public.club_outing_people (
  outing_id uuid not null references public.club_outings (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  confirmed_at timestamptz not null default now(),
  primary key (outing_id, user_id)
);
create index if not exists club_outing_people_user on public.club_outing_people (user_id);

alter table public.club_hikes add column if not exists outing_id uuid references public.club_outings (id) on delete cascade;
create unique index if not exists club_hikes_outing on public.club_hikes (outing_id, user_id);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'club_hikes_one_source') then
    alter table public.club_hikes add constraint club_hikes_one_source check ((log_id is null) <> (outing_id is null));
  end if;
end $$;

alter table public.club_outings enable row level security;
alter table public.club_outing_people enable row level security;
revoke all on public.club_outings from public, anon, authenticated;
revoke all on public.club_outing_people from public, anon, authenticated;

-- Whether a hike that ended at `at` was that day's: up to 4 the next morning,
-- for hikes that finish late.
create or replace function apex_private.on_outing_day(at timestamptz, day date, tz text)
returns boolean
language sql stable set search_path = ''
as $$ select at >= day::timestamp at time zone tz and at < (day::timestamp + interval '28 hours') at time zone tz $$;

-- ---------------------------------------------------------------------------
-- Puts one member's confirmed hikes in the club's ledger. 067 calls it at the
-- end of every sync, after the measured ones are in.
-- ---------------------------------------------------------------------------
create or replace function apex_private.sync_club_confirmed(c uuid, person uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A hike being saved and a confirmation at the same moment take turns, so
  -- neither misses the other and both get counted.
  perform pg_advisory_xact_lock(hashtext('club_confirmed:' || person::text));
  delete from public.club_hikes h where h.club_id = c and h.user_id = person and h.outing_id is not null;
  insert into public.club_hikes (club_id, outing_id, user_id, trail_id, hiked_at, shows_at, km, gain_m)
  select c, o.id, person, o.trail_id,
    -- Noon stands in for a time nobody gave.
    (o.hiked_on + time '12:00') at time zone k.time_zone,
    (o.hiked_on::timestamp + make_interval(days => ceil(s.delay_hours / 24.0)::integer)) at time zone k.time_zone,
    0, 0
  from public.club_shares s
  join public.clubs k on k.id = s.club_id
  join public.club_outings o on o.club_id = s.club_id
  join public.club_outing_people p on p.outing_id = o.id and p.user_id = s.user_id
  -- "Only from now on" doesn't apply: they confirmed this very hike.
  where s.club_id = c and s.user_id = person and s.hikes
    and not exists (
      select 1 from public.club_hikes h
      where h.club_id = c and h.user_id = person and h.log_id is not null
        and apex_private.on_outing_day(h.hiked_at, o.hiked_on, k.time_zone)
    );
end;
$$;

-- A deleted hike no longer stands in for a confirmation. Once per statement:
-- undoing an import deletes hundreds.
create or replace function apex_private.hikes_gone_reconfirm()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform apex_private.sync_club_confirmed(s.club_id, s.user_id)
  from public.club_shares s
  where s.user_id in (select g.user_id from gone g)
    and exists (select 1 from public.club_outing_people p join public.club_outings o on o.id = p.outing_id where p.user_id = s.user_id and o.club_id = s.club_id);
  return null;
exception when others then
  -- Deleting a hike matters more than a club's count.
  raise warning 'club hikes not counted again: %', sqlerrm;
  return null;
end;
$$;
drop trigger if exists hike_logs_reconfirm on public.hike_logs;
create trigger hike_logs_reconfirm
  after delete on public.hike_logs referencing old table as gone
  for each statement execute function apex_private.hikes_gone_reconfirm();

-- ---------------------------------------------------------------------------
-- For the club's owner and admins
-- ---------------------------------------------------------------------------

-- p: {"title", "went", and either "log_id" (one of your own measured hikes) or
-- "hiked_on", "trail_id", "km", "gain_m"}. Answers with the link's code.
create or replace function public.create_club_outing(p_club uuid, p jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(10);
  new_code text;
  invite uuid;
  outing uuid;
  tz text;
  o public.club_outings%rowtype;
begin
  perform apex_private.need_club_admin(p_club);
  perform apex_private.hit('club_outing');
  select c.time_zone into tz from public.clubs c where c.id = p_club;
  o.title := btrim(regexp_replace(coalesce(p ->> 'title', ''), '[[:cntrl:]]+', ' ', 'g'));
  if char_length(o.title) not between 2 and 80 then raise exception 'Give the hike a name, up to 80 letters'; end if;
  if p ->> 'log_id' is not null then
    -- The numbers are read here, not taken from the page.
    select (h.hiked_at at time zone tz)::date, round(h.km, 1), h.gain_m, h.trail_id, true
      into o.hiked_on, o.km, o.gain_m, o.trail_id, o.measured
    from apex_private.hikes_of(auth.uid()) h
    where h.log_id = (p ->> 'log_id')::uuid and h.source in ('recorded', 'import') and h.hiked_at is not null;
    if not found then raise exception 'That isn''t one of your measured hikes'; end if;
  else
    o.hiked_on := (p ->> 'hiked_on')::date;
    o.km := round((p ->> 'km')::numeric, 1);
    o.gain_m := round((p ->> 'gain_m')::numeric);
    o.trail_id := (p ->> 'trail_id')::uuid;
    o.measured := false;
    if o.km is not null and o.km not between 0.1 and 999 then raise exception 'Check the distance'; end if;
    -- The boards' limit (015): 450 m of climb per km.
    if o.gain_m < 0 or o.gain_m > least(coalesce(o.km * 450, 30000), 30000) then raise exception 'Check the climb'; end if;
  end if;
  if o.hiked_on is null or o.hiked_on < '1980-01-01' then raise exception 'Pick the day of the hike'; end if;
  if o.hiked_on > (now() at time zone tz)::date then raise exception 'Add a hike once it''s done'; end if;
  -- Only a trail everyone can look up. A leader's own trail stays theirs.
  select t.id into o.trail_id from public.trails t where t.id = o.trail_id and t.source = 'catalog';

  select string_agg(substr(alphabet, 1 + (get_byte(bytes, n) % 32), 1), '') into new_code from generate_series(0, 9) n;
  insert into public.club_invites (club_id, code, label, created_by, expires_at, outing)
  values (p_club, new_code, left(o.title, 40), auth.uid(), now() + interval '30 days', true) returning id into invite;
  insert into public.club_outings (club_id, invite_id, title, trail_id, hiked_on, km, gain_m, measured, created_by)
  values (p_club, invite, o.title, o.trail_id, o.hiked_on, o.km, o.gain_m, o.measured, auth.uid()) returning id into outing;
  if o.measured or coalesce((p ->> 'went')::boolean, false) then
    insert into public.club_outing_people (outing_id, user_id) values (outing, auth.uid());
    perform apex_private.sync_club_confirmed(p_club, auth.uid());
  end if;
  return new_code;
end;
$$;

-- Off: the link stops working and nobody else can confirm. On: 30 more days.
create or replace function public.set_outing_open(p_outing uuid, p_open boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare o public.club_outings%rowtype;
begin
  select * into o from public.club_outings x where x.id = p_outing;
  perform apex_private.need_club_admin(o.club_id);
  update public.club_invites i set revoked_at = case when p_open then null else now() end,
    expires_at = case when p_open then now() + interval '30 days' else i.expires_at end
  where i.id = o.invite_id;
end;
$$;

create or replace function public.delete_club_outing(p_outing uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare o public.club_outings%rowtype;
begin
  select * into o from public.club_outings x where x.id = p_outing;
  perform apex_private.need_club_admin(o.club_id);
  -- The link goes, and the hike and its confirmations with it.
  delete from public.club_invites i where i.id = o.invite_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- For members
-- ---------------------------------------------------------------------------
create or replace function public.confirm_outing(p_outing uuid, p_there boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  o public.club_outings%rowtype;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  perform apex_private.hit('outing_confirm');
  select * into o from public.club_outings x where x.id = p_outing;
  -- Taking it back always works, also after leaving the club.
  if p_there is not true then
    delete from public.club_outing_people p where p.outing_id = p_outing and p.user_id = uid;
    if found then perform apex_private.sync_club_confirmed(o.club_id, uid); end if;
    return;
  end if;
  if apex_private.club_role(o.club_id) is null then raise exception 'Join the club first'; end if;
  if exists (select 1 from public.club_outing_people p where p.outing_id = p_outing and p.user_id = uid) then return; end if;
  if not exists (select 1 from public.club_invites i where i.id = o.invite_id and i.revoked_at is null and i.expires_at > now()) then
    raise exception 'This hike is closed. Ask a club leader to open it again';
  end if;
  insert into public.club_outing_people (outing_id, user_id) values (p_outing, uid) on conflict do nothing;
  perform apex_private.sync_club_confirmed(o.club_id, uid);
end;
$$;

-- Who came, as this caller may see it: names of members who share theirs, and
-- how many there were. No waiting for their delay: the page tells them so, and
-- they said it themselves. For members only; the callers below check.
create or replace function apex_private.outing_people(p_outing uuid, p_club uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('came', count(*), 'names', coalesce(
    jsonb_agg(jsonb_build_object('display_name', p.display_name, 'username', p.username, 'avatar_path', p.avatar_path) order by p.display_name, p.id)
      filter (where s.hikes and s.named and s.trails and not apex_private.blocked_between(auth.uid(), p.id)), '[]'))
  from public.club_outing_people x
  join public.club_shares s on s.club_id = p_club and s.user_id = x.user_id
  join public.profiles p on p.id = x.user_id
  where x.outing_id = p_outing
$$;

-- What the link opens. Without an account: the club's name and the hike, no
-- people. Null when the link is off, except to members.
create or replace function public.club_outing(p_code text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', o.id, 'title', o.title, 'hiked_on', o.hiked_on, 'km', o.km, 'gain_m', o.gain_m, 'measured', o.measured,
    'trail', t.name, 'region', coalesce(t.region, ''), 'open', x.open, 'club', jsonb_build_object('slug', c.slug, 'name', c.name),
    'member', x.role is not null)
    || case when x.role is null then '{}'::jsonb else apex_private.outing_people(o.id, c.id) || jsonb_build_object(
      'there', exists (select 1 from public.club_outing_people p where p.outing_id = o.id and p.user_id = auth.uid()),
      'share', (select case when not s.hikes then 'off' when s.named and s.trails then 'named' else 'quiet' end from public.club_shares s where s.club_id = c.id and s.user_id = auth.uid()),
      -- Their own hike from that day is what counts.
      'own_hike', exists (select 1 from public.club_hikes h where h.club_id = c.id and h.user_id = auth.uid() and h.log_id is not null
        and apex_private.on_outing_day(h.hiked_at, o.hiked_on, c.time_zone))) end
  from public.club_invites i
  join public.club_outings o on o.invite_id = i.id
  join public.clubs c on c.id = o.club_id
  left join public.trails t on t.id = o.trail_id
  cross join lateral (select i.revoked_at is null and i.expires_at > now() as open, apex_private.club_role(c.id) as role) x
  where i.code = upper(btrim(p_code)) and (x.open or x.role is not null)
$$;

-- The club's hikes in one stretch of time, for members. Only admins get the
-- codes: a link lets people in.
create or replace function public.club_outings_list(p_club uuid, p_period text default 'all')
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  mine text := apex_private.club_role(p_club);
  from_day date;
begin
  if mine is null then raise exception 'Only the club''s members can see its hikes'; end if;
  if p_period is null or p_period not in ('week', 'month', 'year', 'all') then raise exception 'No such period'; end if;
  select (apex_private.club_since(c.time_zone, p_period) at time zone c.time_zone)::date into from_day from public.clubs c where c.id = p_club;
  return (
    with o as (select * from public.club_outings x where x.club_id = p_club and x.hiked_on >= from_day)
    select jsonb_build_object(
      'outings', (select count(*) from o),
      'km', (select coalesce(sum(o.km), 0) from o),
      'times', (select count(*) from o join public.club_outing_people p on p.outing_id = o.id join public.club_members m on m.club_id = p_club and m.user_id = p.user_id),
      'list', coalesce((
        select jsonb_agg(r.row order by r.hiked_on desc, r.created_at desc) from (
          select o.hiked_on, o.created_at, jsonb_build_object('id', o.id, 'title', o.title, 'hiked_on', o.hiked_on, 'km', o.km, 'gain_m', o.gain_m, 'measured', o.measured,
            'trail', t.name, 'region', coalesce(t.region, ''), 'open', i.revoked_at is null and i.expires_at > now(),
            'there', exists (select 1 from public.club_outing_people p where p.outing_id = o.id and p.user_id = auth.uid()))
            || apex_private.outing_people(o.id, p_club)
            || case when mine in ('owner', 'admin') then jsonb_build_object('code', i.code) else '{}' end as row
          from o join public.club_invites i on i.id = o.invite_id left join public.trails t on t.id = o.trail_id
          order by o.hiked_on desc, o.created_at desc limit 100
        ) r), '[]'))
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Your own hikes on the web (066), now with club hikes you confirmed. They
-- have no distance, and give way to any hike of yours from that day. For those
-- rows log_id is the club hike's id and platform is the club's name.
-- ---------------------------------------------------------------------------
create or replace function apex_private.hikes_of(person uuid)
returns table (log_id uuid, trail_id uuid, hiked_at timestamptz, km numeric, gain_m integer, seconds integer, source text, platform text, batch_id uuid, hidden boolean)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select l.id, l.trail_id,
    case when l.date_unknown then null else l.created_at end,
    coalesce(s.km, round((st_length(l.recorded_path) / 1000)::numeric, 2), l.distance_km),
    coalesce(s.gain_m, l.elevation_gain_m),
    nullif(l.duration_seconds, 0),
    case when s.log_id is not null then 'import' when l.recorded_path is not null then 'recorded' else 'logged' end,
    s.platform, s.batch_id, l.hidden
  from public.hike_logs l
  left join public.hike_sources s on s.log_id = l.id
  where l.user_id = person
  union all
  select o.id, o.trail_id, (o.hiked_on + time '12:00') at time zone c.time_zone, null, null, null, 'confirmed', c.name, null, true
  from public.club_outing_people p
  join public.club_outings o on o.id = p.outing_id
  join public.clubs c on c.id = o.club_id
  where p.user_id = person
    and not exists (select 1 from public.hike_logs l where l.user_id = person and not l.date_unknown
      and apex_private.on_outing_day(l.created_at, o.hiked_on, c.time_zone));
$$;

create or replace function public.my_hikes(p_limit integer default 50, p_offset integer default 0)
returns table (log_id uuid, trail_id uuid, name text, region text, hiked_at timestamptz, km numeric, gain_m integer, seconds integer, source text, platform text, hidden boolean, score numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select h.log_id, h.trail_id, coalesce(o.title, t.name), coalesce(t.region, ''), h.hiked_at, h.km, h.gain_m, h.seconds, h.source, h.platform, h.hidden, r.score
  from apex_private.hikes_of(auth.uid()) h
  left join public.trails t on t.id = h.trail_id
  left join public.club_outings o on h.source = 'confirmed' and o.id = h.log_id
  left join public.trail_rankings r on r.user_id = auth.uid() and r.trail_id = h.trail_id and r.hike_type = 'hike'
  where auth.uid() is not null
  order by h.hiked_at desc nulls last, h.log_id
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
$$;

-- ---------------------------------------------------------------------------
-- Grants. Live gives every new function to everyone, so take it all back first.
-- ---------------------------------------------------------------------------
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'apex_private' and p.proname in ('on_outing_day', 'sync_club_confirmed', 'hikes_gone_reconfirm', 'outing_people', 'hikes_of'))
       or (n.nspname = 'public' and p.proname in ('create_club_outing', 'set_outing_open', 'delete_club_outing', 'confirm_outing', 'club_outing', 'club_outings_list', 'my_hikes'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if f::text !~ '^apex_private\.' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
-- Signed out: what the link is for.
grant execute on function public.club_outing(text) to anon;
