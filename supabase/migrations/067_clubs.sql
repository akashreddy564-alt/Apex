-- 067: Apex Clubs.
--
-- A club is its own thing beside groups (012) and schools (017). Groups are
-- capped at 50, joined at once by code, handed to the longest member when the
-- owner leaves, and alert people when they're passed; installed versions of
-- the app call all of that. Clubs need admins, approval, a public page and a
-- say over what is shared, so they get their own container and reuse what is
-- under it: accounts, hike_logs, rankings, trail boards, blocks, rate limits.
--
-- What a club can see
--   club_hikes is the only thing club numbers are made from. A hike is in it
--   only while its hiker is a member and shares hikes with that club: leaving,
--   turning sharing off or deleting the hike takes it out at once. It holds a
--   distance, a climb, a time and (for a trail everyone can look up) which
--   trail. Never a route, a start point or a private trail's name: clubs have
--   no way to get those.
--   club_shares is each member's choice, readable only by them.
--   A hike shows up only after the hiker's delay (a day unless they change it),
--   counted from when it ended, so nothing here says who is out right now.
--   The one exception is a name on a club hike (068): it shows as soon as its
--   owner says they were there, and the pages tell them so first.
--
-- What counts: hikes measured by GPS with real times, recorded in Apex or
-- imported. Typed-in and undated hikes don't. Climb has the boards' caps (015).
--
-- What visitors see on a public club's page: totals only, and only once 5
-- people make them up; a trail needs 3. Never names, places on a board or dates.
--
-- Safe to run more than once. Needs 066. To take it out: drop the two
-- *_clubs triggers, the functions and the club* tables below.

insert into apex_private.rate_limits (action, max_count) values
  ('club_create', 3), ('club_join', 15), ('club_invite', 20)
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- Tables. No one touches them directly except to read their own choices.
-- ---------------------------------------------------------------------------
create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$'),
  name text not null check (char_length(btrim(name)) between 2 and 80 and name !~ '[[:cntrl:]]'),
  description text not null default '' check (char_length(description) <= 600),
  region text not null default '' check (char_length(region) <= 80 and region !~ '[[:cntrl:]]'),
  website text check (website ~ '^https?://[^\s<>"]{3,200}$'),
  logo_path text,
  cover_path text,
  -- public: anyone can open the page. private: members only.
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  -- open: anyone who opens it. approval: an admin says yes. invite: a link only.
  joining text not null default 'approval' check (joining in ('open', 'approval', 'invite')),
  time_zone text not null default 'UTC',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (logo_path is null or logo_path ~ ('^' || id::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$')),
  check (cover_path is null or cover_path ~ ('^' || id::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$'))
);

create table if not exists public.club_invites (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  label text not null default '' check (char_length(label) <= 40),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  -- Made with a club hike (068), and shown with it instead of in the list of links.
  outing boolean not null default false
);
create index if not exists club_invites_club on public.club_invites (club_id, created_at desc);

create table if not exists public.club_members (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  -- Which link brought them, for the club's own count.
  invite_id uuid references public.club_invites (id) on delete set null,
  primary key (club_id, user_id)
);
create index if not exists club_members_user on public.club_members (user_id);

create table if not exists public.club_shares (
  club_id uuid not null,
  user_id uuid not null,
  -- Count my hikes in the club's totals.
  hikes boolean not null default false,
  -- Show my name on boards and beside my hikes.
  named boolean not null default false,
  -- Say which trails I hiked, and count my rankings in the club's favorites.
  trails boolean not null default false,
  -- Count hikes I import from other apps as well.
  imports boolean not null default false,
  -- Only hikes after this. Null means all of them.
  since timestamptz,
  delay_hours integer not null default 24 check (delay_hours between 24 and 336),
  updated_at timestamptz not null default now(),
  primary key (club_id, user_id),
  foreign key (club_id, user_id) references public.club_members (club_id, user_id) on delete cascade
);

create table if not exists public.club_requests (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  note text not null default '' check (char_length(note) <= 200),
  -- What they agreed to share, applied if they're let in.
  share jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'declined', 'removed')),
  created_at timestamptz not null default now(),
  primary key (club_id, user_id)
);

-- Hikes their owner keeps out of every club.
create table if not exists public.club_hike_opt_outs (
  log_id uuid primary key references public.hike_logs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade
);

create table if not exists public.club_hikes (
  club_id uuid not null,
  -- The measured hike. Null for one confirmed on a club hike (068).
  log_id uuid references public.hike_logs (id) on delete cascade,
  user_id uuid not null,
  -- A catalog trail, or null.
  trail_id uuid references public.trails (id) on delete set null,
  hiked_at timestamptz not null,
  shows_at timestamptz not null,
  km numeric(7, 2) not null,
  gain_m integer not null,
  unique (club_id, log_id),
  foreign key (club_id, user_id) references public.club_members (club_id, user_id) on delete cascade
);
create index if not exists club_hikes_time on public.club_hikes (club_id, hiked_at desc) include (user_id, trail_id, shows_at, km, gain_m, log_id);
create index if not exists club_hikes_member on public.club_hikes (club_id, user_id, hiked_at);
create index if not exists club_hikes_log on public.club_hikes (log_id);

do $$
declare t text;
begin
  foreach t in array array['clubs', 'club_invites', 'club_members', 'club_shares', 'club_requests', 'club_hike_opt_outs', 'club_hikes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;
grant select on public.club_shares to authenticated;
grant select on public.club_hike_opt_outs to authenticated;
drop policy if exists club_shares_own on public.club_shares;
create policy club_shares_own on public.club_shares for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists club_hike_opt_outs_own on public.club_hike_opt_outs;
create policy club_hike_opt_outs_own on public.club_hike_opt_outs for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Who is asking
-- ---------------------------------------------------------------------------
create or replace function apex_private.club_role(c uuid)
returns text
language sql stable security definer set search_path = ''
as $$ select m.role from public.club_members m where m.club_id = c and m.user_id = auth.uid() $$;

create or replace function apex_private.need_club_admin(c uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if coalesce(apex_private.club_role(c), '') not in ('owner', 'admin') then
    raise exception 'Only the club''s admins can do that';
  end if;
end;
$$;

-- For the storage rule below: may you change this club's pictures?
create or replace function public.can_edit_club(c text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.club_members m
    where m.club_id::text = c and m.user_id = auth.uid() and m.role in ('owner', 'admin')
  )
$$;

-- ---------------------------------------------------------------------------
-- The ledger: puts a member's hikes in a club, as their choices say.
-- One hike when `only_log` is given, otherwise all of theirs.
-- ---------------------------------------------------------------------------
create or replace function apex_private.sync_club_hikes(c uuid, person uuid, only_log uuid default null)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  -- Takes turns with a change of mind, so a hike being saved right now can't
  -- be counted under the old choice.
  perform 1 from public.club_shares s where s.club_id = c and s.user_id = person for share;
  delete from public.club_hikes h where h.club_id = c and h.user_id = person and (only_log is null or h.log_id = only_log);
  insert into public.club_hikes (club_id, log_id, user_id, trail_id, hiked_at, shows_at, km, gain_m)
  select c, l.id, person,
    -- Kept off the feed in the app means the club isn't told the trail either.
    -- Imports are always off the feed, so they go by the import choice alone.
    case when t.source = 'catalog' and (src.log_id is not null or not l.hidden) then t.id end,
    l.created_at,
    -- Always at midnight where the club is. Showing a hike the moment it
    -- ended, or exactly a day later, would tell the club what time that was.
    (date_trunc('day', l.created_at at time zone c2.time_zone) + make_interval(days => ceil(s.delay_hours / 24.0)::integer)) at time zone c2.time_zone,
    coalesce(src.km, round((st_length(l.recorded_path) / 1000)::numeric, 2)),
    case
      when src.log_id is null then apex_private.board_gain(l.trail_id, l.elevation_gain_m, l.recorded_path)
      -- The same caps, on what the import measured. 3,000 m is a day's.
      else least(
        coalesce(src.gain_m, 0),
        3000 * greatest(ceil(extract(epoch from src.ended_at - src.started_at) / 86400), 1)::integer,
        coalesce(case when t.source = 'catalog' then round(t.elevation_gain_m * 1.5)::integer end, 2147483647)
      )
    end
  from public.club_shares s
  join public.clubs c2 on c2.id = s.club_id
  join public.hike_logs l on l.user_id = person and (only_log is null or l.id = only_log)
  join public.trails t on t.id = l.trail_id
  left join public.hike_sources src on src.log_id = l.id
  where s.club_id = c and s.user_id = person and s.hikes
    and not l.date_unknown
    and l.created_at <= now() + interval '1 day'
    and (s.since is null or l.created_at >= s.since)
    and case when src.log_id is null then l.recorded_path is not null else s.imports and src.started_at is not null end
    and not exists (select 1 from public.club_hike_opt_outs o where o.log_id = l.id);
  -- Club hikes they confirmed (068): a measured hike takes the place of one.
  if to_regprocedure('apex_private.sync_club_confirmed(uuid, uuid)') is not null then
    perform apex_private.sync_club_confirmed(c, person);
  end if;
end;
$$;

-- Keeps every club of a hiker's up to date. Saving a hike matters more than
-- a club's totals, so a failure here never stops it.
create or replace function apex_private.hike_to_clubs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  log uuid;
begin
  -- In the body, not above: only errors in here are caught below.
  if tg_table_name = 'hike_logs' then log := new.id; else log := new.log_id; end if;
  perform apex_private.sync_club_hikes(s.club_id, new.user_id, log)
  from public.club_shares s where s.user_id = new.user_id;
  return null;
exception when others then
  raise warning 'club sync failed for hike %: %', log, sqlerrm;
  -- Out of the clubs, then, rather than there under an old choice.
  delete from public.club_hikes h where h.log_id = log;
  return null;
end;
$$;
drop trigger if exists hike_logs_clubs on public.hike_logs;
create trigger hike_logs_clubs
  after insert or update of trail_id, recorded_path, elevation_gain_m, created_at, date_unknown, hidden on public.hike_logs
  for each row execute function apex_private.hike_to_clubs();
drop trigger if exists hike_sources_clubs on public.hike_sources;
create trigger hike_sources_clubs
  after insert on public.hike_sources
  for each row execute function apex_private.hike_to_clubs();

-- Reads {"hikes": true, "named": …, "since": "now" | "all", …}. Anything missing is off.
create or replace function apex_private.save_club_share(c uuid, person uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_since timestamptz;
  had boolean;
begin
  select s.since, s.hikes into old_since, had from public.club_shares s where s.club_id = c and s.user_id = person;
  insert into public.club_shares as s (club_id, user_id, hikes, named, trails, imports, since, delay_hours)
  values (
    c, person,
    coalesce((p ->> 'hikes')::boolean, false),
    coalesce((p ->> 'named')::boolean, false),
    -- A trail list without a name would only invite guessing.
    coalesce((p ->> 'trails')::boolean and (p ->> 'named')::boolean, false),
    coalesce((p ->> 'imports')::boolean, false),
    -- "From now on" keeps the day it was first chosen.
    case when p ->> 'since' = 'all' then null when had and old_since is not null then old_since else now() end,
    least(greatest(coalesce((p ->> 'delay_hours')::integer, 24), 24), 336)
  )
  on conflict (club_id, user_id) do update set
    hikes = excluded.hikes, named = excluded.named, trails = excluded.trails, imports = excluded.imports,
    since = excluded.since, delay_hours = excluded.delay_hours, updated_at = now();
  perform apex_private.sync_club_hikes(c, person);
end;
$$;

-- A club is never without an owner: when the last one goes, the longest-
-- serving admin takes over, else the longest-serving member. Empty clubs go.
create or replace function apex_private.club_keeps_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  heir uuid;
begin
  -- One at a time. No row means the club itself is being deleted.
  perform 1 from public.clubs c where c.id = old.club_id for update;
  if not found then return null; end if;
  -- The heir may be leaving at this very moment; then look again.
  loop
    if exists (select 1 from public.club_members m where m.club_id = old.club_id and m.role = 'owner') then return null; end if;
    heir := null;
    select x.user_id into heir from public.club_members x where x.club_id = old.club_id
    order by (x.role = 'admin') desc, x.joined_at, x.user_id limit 1;
    if heir is null then
      delete from public.clubs c where c.id = old.club_id;
      return null;
    end if;
    update public.club_members m set role = 'owner' where m.club_id = old.club_id and m.user_id = heir;
  end loop;
end;
$$;
drop trigger if exists club_members_keep_owner on public.club_members;
create trigger club_members_keep_owner
  after delete on public.club_members
  for each row when (old.role = 'owner') execute function apex_private.club_keeps_owner();

-- ---------------------------------------------------------------------------
-- Making and changing a club
-- ---------------------------------------------------------------------------
create or replace function public.club_slug_free(p_slug text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_slug ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$'
    and p_slug not in ('create', 'new', 'manage', 'admin', 'apex', 'join', 'settings', 'search', 'discover', 'demo', 'api', 'about', 'help')
    and not exists (select 1 from public.clubs c where c.slug = p_slug)
$$;

create or replace function public.create_club(p_slug text, p_name text, p_region text default '', p_time_zone text default 'UTC')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  new_id uuid;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.profiles p where p.id = uid and p.terms_accepted_at is not null) then
    raise exception 'terms_required';
  end if;
  if not coalesce(public.club_slug_free(p_slug), false) then raise exception 'That web address is taken or can''t be used'; end if;
  perform apex_private.hit('club_create');
  insert into public.clubs (slug, name, region, time_zone, created_by)
  values (p_slug, btrim(p_name), btrim(coalesce(p_region, '')),
    case when exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_time_zone) then p_time_zone else 'UTC' end, uid)
  returning id into new_id;
  insert into public.club_members (club_id, user_id, role) values (new_id, uid, 'owner');
  -- Sharing starts off for the person who makes it too.
  perform apex_private.save_club_share(new_id, uid, '{}');
  return p_slug;
end;
$$;

-- Only the keys that are sent change.
create or replace function public.update_club(p_club uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform apex_private.need_club_admin(p_club);
  update public.clubs c set
    name = case when p ? 'name' then btrim(p ->> 'name') else c.name end,
    description = case when p ? 'description' then btrim(p ->> 'description') else c.description end,
    region = case when p ? 'region' then btrim(p ->> 'region') else c.region end,
    website = case when p ? 'website' then nullif(btrim(p ->> 'website'), '') else c.website end,
    logo_path = case when p ? 'logo_path' then nullif(p ->> 'logo_path', '') else c.logo_path end,
    cover_path = case when p ? 'cover_path' then nullif(p ->> 'cover_path', '') else c.cover_path end,
    visibility = case when p ? 'visibility' then p ->> 'visibility' else c.visibility end,
    joining = case when p ? 'joining' then p ->> 'joining' else c.joining end
  where c.id = p_club;
end;
$$;

create or replace function public.delete_club(p_club uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if apex_private.club_role(p_club) is distinct from 'owner' then raise exception 'Only the club''s owner can delete it'; end if;
  delete from public.clubs c where c.id = p_club;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invite links
-- ---------------------------------------------------------------------------
create or replace function public.create_club_invite(p_club uuid, p_label text default '', p_days integer default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(10);
  new_code text;
begin
  perform apex_private.need_club_admin(p_club);
  perform apex_private.hit('club_invite');
  select string_agg(substr(alphabet, 1 + (get_byte(bytes, n) % 32), 1), '') into new_code from generate_series(0, 9) n;
  insert into public.club_invites (club_id, code, label, created_by, expires_at)
  values (p_club, new_code, left(btrim(coalesce(p_label, '')), 40), auth.uid(),
    case when p_days > 0 then now() + make_interval(days => least(p_days, 365)) end);
  return new_code;
end;
$$;

create or replace function public.revoke_club_invite(p_invite uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare c uuid;
begin
  select i.club_id into c from public.club_invites i where i.id = p_invite;
  perform apex_private.need_club_admin(c);
  update public.club_invites i set revoked_at = now() where i.id = p_invite and i.revoked_at is null;
end;
$$;

create or replace function public.club_invites_list(p_club uuid)
returns table (id uuid, code text, label text, created_at timestamptz, expires_at timestamptz, revoked boolean, joined integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform apex_private.need_club_admin(p_club);
  return query
  select i.id, i.code, i.label, i.created_at, i.expires_at, i.revoked_at is not null,
    (select count(*)::integer from public.club_members m where m.invite_id = i.id)
  from public.club_invites i where i.club_id = p_club and not i.outing order by i.revoked_at is not null, i.created_at desc limit 50;
end;
$$;

create or replace function apex_private.live_invite(p_code text)
returns public.club_invites
language sql stable security definer set search_path = ''
as $$
  select i from public.club_invites i
  where i.code = upper(btrim(p_code)) and i.revoked_at is null and (i.expires_at is null or i.expires_at > now())
$$;

-- What an invite link shows before anyone signs in. Null when it no longer works.
create or replace function public.club_invite(p_code text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('slug', c.slug, 'name', c.name, 'region', c.region, 'description', c.description,
    'logo_path', c.logo_path, 'cover_path', c.cover_path,
    'members', (select count(*) from public.club_members m where m.club_id = c.id))
  from public.clubs c where c.id = (apex_private.live_invite(p_code)).club_id
$$;

-- ---------------------------------------------------------------------------
-- Joining, leaving, sharing
-- ---------------------------------------------------------------------------

-- joined | requested | invite_only | bad_invite | removed | full
create or replace function public.join_club(p_slug text, p_code text default null, p_share jsonb default '{}', p_note text default '')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  c public.clubs%rowtype;
  inv public.club_invites%rowtype;
  asked text;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.profiles p where p.id = uid and p.terms_accepted_at is not null) then
    raise exception 'terms_required';
  end if;
  perform apex_private.hit('club_join');
  select * into c from public.clubs x where x.slug = p_slug for update;
  if not found then raise exception 'No club here'; end if;
  if exists (select 1 from public.club_members m where m.club_id = c.id and m.user_id = uid) then return 'joined'; end if;
  select r.status into asked from public.club_requests r where r.club_id = c.id and r.user_id = uid;
  if asked = 'removed' then return 'removed'; end if;
  if (select count(*) from public.club_members m where m.club_id = c.id) >= 5000 then return 'full'; end if;

  if p_code is not null then
    inv := apex_private.live_invite(p_code);
    if inv.club_id is distinct from c.id then inv := null; end if;
  end if;
  if inv.id is null and c.joining <> 'open' then
    if p_code is not null then return 'bad_invite'; end if;
    if c.joining = 'invite' then return 'invite_only'; end if;
    -- Asking again after a no changes nothing, and doesn't say so.
    insert into public.club_requests (club_id, user_id, note, share)
    values (c.id, uid, left(regexp_replace(btrim(coalesce(p_note, '')), '[[:cntrl:]]+', ' ', 'g'), 200), coalesce(p_share, '{}'))
    on conflict (club_id, user_id) do update set note = excluded.note, share = excluded.share;
    return 'requested';
  end if;

  insert into public.club_members (club_id, user_id, invite_id) values (c.id, uid, inv.id);
  perform apex_private.save_club_share(c.id, uid, coalesce(p_share, '{}'));
  delete from public.club_requests r where r.club_id = c.id and r.user_id = uid;
  return 'joined';
end;
$$;

create or replace function public.leave_club(p_club uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from public.club_members m where m.club_id = p_club and m.user_id = auth.uid();
  delete from public.club_requests r where r.club_id = p_club and r.user_id = auth.uid() and r.status = 'pending';
end;
$$;

create or replace function public.set_club_share(p_club uuid, p_share jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if apex_private.club_role(p_club) is null then raise exception 'You''re not in this club'; end if;
  perform apex_private.save_club_share(p_club, auth.uid(), coalesce(p_share, '{}'));
end;
$$;

-- Keeps one of your hikes out of every club, or lets it back in.
-- Imports only, so a page left open can't bring back older choices. Turning
-- them on also counts hikes from before you joined: that's what an import is.
create or replace function public.set_club_imports(p_club uuid, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  update public.club_shares s set imports = p_on, since = case when p_on then null else s.since end, updated_at = now()
  where s.club_id = p_club and s.user_id = auth.uid() and s.hikes;
  if not found then raise exception 'You''re not sharing hikes with this club'; end if;
  perform apex_private.sync_club_hikes(p_club, auth.uid());
end;
$$;

create or replace function public.keep_hike_from_clubs(p_log uuid, p_keep boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.hike_logs l where l.id = p_log and l.user_id = auth.uid()) then
    raise exception 'That isn''t one of your hikes';
  end if;
  if p_keep then
    insert into public.club_hike_opt_outs (log_id, user_id) values (p_log, auth.uid()) on conflict do nothing;
  else
    delete from public.club_hike_opt_outs o where o.log_id = p_log;
  end if;
  perform apex_private.sync_club_hikes(m.club_id, auth.uid(), p_log) from public.club_members m where m.user_id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- Members and admins
-- ---------------------------------------------------------------------------
create or replace function public.club_people(p_club uuid, p_offset integer default 0)
returns table (user_id uuid, username text, display_name text, avatar_path text, role text, joined_at timestamptz, is_me boolean)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.username, p.display_name, p.avatar_path, m.role, m.joined_at, p.id = auth.uid()
  from public.club_members m join public.profiles p on p.id = m.user_id
  where m.club_id = p_club and apex_private.club_role(p_club) is not null
    -- Admins see everyone, or blocking them would be a way not to be removed.
    and (apex_private.club_role(p_club) in ('owner', 'admin') or not apex_private.blocked_between(auth.uid(), p.id))
  order by array_position(array['owner', 'admin', 'member'], m.role), m.joined_at, p.id
  limit 500 offset greatest(p_offset, 0)
$$;

create or replace function public.club_waiting(p_club uuid)
returns table (user_id uuid, username text, display_name text, avatar_path text, note text, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform apex_private.need_club_admin(p_club);
  return query
  select p.id, p.username, p.display_name, p.avatar_path, r.note, r.created_at
  from public.club_requests r join public.profiles p on p.id = r.user_id
  where r.club_id = p_club and r.status = 'pending' order by r.created_at limit 200;
end;
$$;

create or replace function public.answer_club_request(p_club uuid, p_person uuid, p_yes boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare wanted jsonb;
begin
  perform apex_private.need_club_admin(p_club);
  if not p_yes then
    update public.club_requests r set status = 'declined' where r.club_id = p_club and r.user_id = p_person and r.status = 'pending';
    return;
  end if;
  delete from public.club_requests r where r.club_id = p_club and r.user_id = p_person and r.status = 'pending' returning r.share into wanted;
  if not found then return; end if;
  insert into public.club_members (club_id, user_id) values (p_club, p_person) on conflict do nothing;
  perform apex_private.save_club_share(p_club, p_person, wanted);
end;
$$;

create or replace function public.set_club_role(p_club uuid, p_person uuid, p_role text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if apex_private.club_role(p_club) is distinct from 'owner' then raise exception 'Only the club''s owner can do that'; end if;
  if p_role not in ('owner', 'admin', 'member') or p_role is null then raise exception 'No such role'; end if;
  if p_person = auth.uid() then raise exception 'Make someone else the owner first'; end if;
  update public.club_members m set role = p_role where m.club_id = p_club and m.user_id = p_person;
  if not found then raise exception 'They''re not in this club'; end if;
  -- One owner: handing it over makes you an admin.
  if p_role = 'owner' then
    update public.club_members m set role = 'admin' where m.club_id = p_club and m.user_id = auth.uid();
  end if;
end;
$$;

create or replace function public.remove_from_club(p_club uuid, p_person uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform apex_private.need_club_admin(p_club);
  delete from public.club_members m
  where m.club_id = p_club and m.user_id = p_person and m.user_id <> auth.uid()
    -- Admins can't remove each other; the owner can remove anyone.
    and (m.role = 'member' or (m.role = 'admin' and apex_private.club_role(p_club) = 'owner'));
  if not found then raise exception 'You can''t remove them'; end if;
  insert into public.club_requests (club_id, user_id, status) values (p_club, p_person, 'removed')
  on conflict (club_id, user_id) do update set status = 'removed';
end;
$$;

-- ---------------------------------------------------------------------------
-- Reading a club
-- ---------------------------------------------------------------------------
create or replace function public.my_clubs()
returns table (id uuid, slug text, name text, region text, logo_path text, cover_path text, role text, members integer, waiting integer, status text)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.slug, c.name, c.region, c.logo_path, c.cover_path, m.role,
    (select count(*)::integer from public.club_members x where x.club_id = c.id),
    case when m.role in ('owner', 'admin') then (select count(*)::integer from public.club_requests r where r.club_id = c.id and r.status = 'pending') else 0 end,
    'member'
  from public.club_members m join public.clubs c on c.id = m.club_id where m.user_id = auth.uid()
  union all
  select c.id, c.slug, c.name, c.region, c.logo_path, c.cover_path, null, null, 0, 'requested'
  from public.club_requests r join public.clubs c on c.id = r.club_id where r.user_id = auth.uid() and r.status in ('pending', 'declined')
  order by 10, 3
$$;

-- Start of the period and of the one before it.
create or replace function apex_private.club_since(tz text, period text)
returns timestamptz
language sql stable set search_path = ''
as $$ select case when period in ('week', 'month', 'year') then public.period_start(tz, period) else '-infinity'::timestamptz end $$;

-- What a club may add up in one stretch of time. People who share without
-- their name count a calendar month at a time, and only in months when three
-- of them besides you were out: with fewer, the total minus the board would be exactly
-- what one of them did. Whole months, so that no two totals differ by less
-- than such a month either. Weeks leave them out (p_quiet false).
-- Only people who measured a hike make up the three: one confirmed on a club
-- hike (068) adds no distance, so it wouldn't hide anyone's.
create or replace function apex_private.club_counted(p_club uuid, p_from timestamptz, p_to timestamptz, p_quiet boolean)
returns table (user_id uuid, trail_id uuid, hiked_at timestamptz, km numeric, gain_m integer, measured boolean)
language sql stable security definer set search_path = ''
as $$
  -- In two steps so the time index is used, however short the stretch.
  with x as materialized (
    select y.user_id, y.trail_id, y.hiked_at, y.km, y.gain_m, y.log_id is not null as measured from public.club_hikes y
    where y.club_id = p_club and y.hiked_at >= p_from and y.hiked_at < p_to and y.shows_at <= now()
  ), h as (
    select x.*, s.named, case when not s.named then date_trunc('month', x.hiked_at at time zone c.time_zone) end as month
    from x join public.club_shares s on s.club_id = p_club and s.user_id = x.user_id and s.hikes
    join public.clubs c on c.id = p_club
    where s.named or p_quiet
  ), quiet as (select h.month from h where not h.named group by h.month having count(distinct h.user_id) filter (where h.measured and h.user_id is distinct from auth.uid()) >= 3)
  select h.user_id, case when h.named then h.trail_id end, h.hiked_at, h.km, h.gain_m, h.measured
  from h where h.named or h.month in (select q.month from quiet q)
$$;

-- Two figures: 25,164 is 25,000. Visitors could otherwise subtract one
-- number from another to get one person's.
create or replace function apex_private.about(n numeric)
returns numeric
language sql immutable set search_path = ''
as $$ select case when abs(n) < 10 then round(n) else round(n, 1 - floor(log(abs(n)))::integer) end $$;

-- Totals for one stretch of time. A visitor gets them rounded, and null when
-- fewer than five people make them up. Visitors' are about measured hikes only,
-- so the five are five distances.
create or replace function apex_private.club_totals(c uuid, since timestamptz, until timestamptz, visitor boolean, quiet boolean)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case
    when not visitor then jsonb_build_object('hikes', count(*), 'km', coalesce(sum(h.km), 0), 'gain_m', coalesce(sum(h.gain_m), 0),
      'people', count(distinct h.user_id), 'trails', count(distinct h.trail_id))
    when count(distinct h.user_id) >= 5 then jsonb_build_object('hikes', apex_private.about(count(*)), 'km', apex_private.about(sum(h.km)), 'gain_m', apex_private.about(sum(h.gain_m)),
      'people', count(distinct h.user_id), 'trails', count(distinct h.trail_id))
  end
  from apex_private.club_counted(c, since, until, quiet) h where h.measured or not visitor
$$;

create or replace function public.club_page(p_slug text, p_period text default 'month')
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  c public.clubs%rowtype;
  mine text;
  asked text;
  floor_trail integer;
  from_at timestamptz;
  before timestamptz;
  before_end timestamptz;
  too_few boolean := false;
  show_weeks boolean := true;
  step interval;
  result jsonb;
begin
  if p_period is null or p_period not in ('week', 'month', 'year', 'all') then raise exception 'No such period'; end if;
  select * into c from public.clubs x where x.slug = lower(p_slug);
  if not found then return null; end if;
  mine := apex_private.club_role(c.id);
  if mine is null then
    select case when r.status = 'removed' then 'removed' else 'requested' end into asked
    from public.club_requests r where r.club_id = c.id and r.user_id = auth.uid();
  end if;

  result := jsonb_build_object(
    'club', jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'region', c.region,
      'logo_path', c.logo_path, 'cover_path', c.cover_path, 'visibility', c.visibility, 'joining', c.joining),
    'role', mine, 'asked', asked);
  -- Behind a closed door there is a name, and that you can ask.
  if mine is null and c.visibility <> 'public' then
    return result || jsonb_build_object('locked', true, 'club', (result -> 'club') - 'id' - 'logo_path' - 'cover_path');
  end if;

  floor_trail := case when mine is null then 3 else 1 end;
  from_at := apex_private.club_since(c.time_zone, p_period);
  step := case p_period when 'week' then interval '7 days' when 'month' then interval '1 month' when 'year' then interval '1 year' end;
  if step is not null then
    -- As far into last month as today is into this one.
    before := ((from_at at time zone c.time_zone) - step) at time zone c.time_zone;
    -- Whole days: an end that moved with the clock would give away the hour
    -- of each hike as it passed.
    before_end := least(((before at time zone c.time_zone) + (date_trunc('day', now() at time zone c.time_zone) - (from_at at time zone c.time_zone))) at time zone c.time_zone, from_at);
  end if;
  -- Visitors only ever get figures about people who share with their name, and
  -- never two figures whose difference is one to four people.
  if mine is null then
    -- Any stretch that starts later can be subtracted from this one. Someone is
    -- in what's left when their first hike here is before the later start.
    with firsts as materialized (
      select f.at from public.club_shares s
      cross join lateral (
        select h.hiked_at as at from public.club_hikes h
        where h.club_id = c.id and h.user_id = s.user_id and h.log_id is not null and h.hiked_at >= from_at and h.shows_at <= now()
        order by h.hiked_at limit 1
      ) f
      where s.club_id = c.id and s.hikes and s.named
    )
    select exists (
      select 1 from unnest(array['week', 'month', 'year']) p(name)
      cross join lateral (select apex_private.club_since(c.time_zone, p.name) as start) o
      join firsts f on f.at < o.start
      where o.start > from_at
      group by p.name having count(*) < 5
    ) into too_few;
    -- The weekly chart adds twelve more starts to subtract. Cut all of time at
    -- every start shown anywhere: when each piece has nobody or at least five
    -- people, so does anything that can be worked out from them.
    with cuts as (
      select '-infinity'::timestamptz as at
      union select apex_private.club_since(c.time_zone, p.name) from unnest(array['month', 'year']) p(name)
      union select g.start at time zone c.time_zone
        from generate_series(date_trunc('week', now() at time zone c.time_zone) - interval '11 weeks', date_trunc('week', now() at time zone c.time_zone), interval '1 week') g(start)
    ), pieces as (select k.at, lead(k.at, 1, 'infinity') over (order by k.at) as ends from cuts k)
    select not exists (
      select 1 from pieces x join public.club_shares s on s.club_id = c.id and s.hikes and s.named
      where exists (select 1 from public.club_hikes h
        where h.club_id = c.id and h.user_id = s.user_id and h.log_id is not null and h.hiked_at >= x.at and h.hiked_at < x.ends and h.shows_at <= now())
      group by x.at having count(*) < 5
    ) into show_weeks;
  end if;

  return result || jsonb_build_object(
    'locked', false,
    'club', (result -> 'club') || jsonb_build_object('description', c.description, 'website', c.website, 'created_at', c.created_at,
      'members', (select count(*) from public.club_members m where m.club_id = c.id)),
    'totals', case
      when too_few then null
      else apex_private.club_totals(c.id, from_at, 'infinity', mine is null, mine is not null and p_period <> 'week') end,
    -- Part of a month can't include nameless people, so the comparison is
    -- between people on the board, then and now.
    'pace', case when step is not null and mine is not null then jsonb_build_object(
      'now', (select coalesce(sum(h.gain_m), 0) from apex_private.club_counted(c.id, from_at, 'infinity', false) h),
      'before', (select coalesce(sum(h.gain_m), 0) from apex_private.club_counted(c.id, before, before_end, false) h)) end,
    -- Empty here can only mean nobody was out: one to four people hide it all.
    'weeks', case when show_weeks then (
      select jsonb_agg(jsonb_build_object('start', w.start, 'km', coalesce(w.t -> 'km', '0'), 'gain_m', coalesce(w.t -> 'gain_m', '0'), 'hikes', coalesce(w.t -> 'hikes', '0')) order by w.start)
      from (
        select g.start::date as start,
          apex_private.club_totals(c.id, g.start at time zone c.time_zone, (g.start + interval '1 week') at time zone c.time_zone, mine is null, false) as t
        from generate_series(date_trunc('week', now() at time zone c.time_zone) - interval '11 weeks', date_trunc('week', now() at time zone c.time_zone), interval '1 week') g(start)
      ) w
    ) end,
    -- Where the trail is comes from the public catalog, never from a hiker.
    'trails', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.trail_id, 'name', x.name, 'region', x.region, 'km', x.distance_km, 'people', x.people, 'hikes', x.hikes,
        'lon', round(st_x(x.at)::numeric, 4), 'lat', round(st_y(x.at)::numeric, 4)) order by x.people desc, x.hikes desc, x.name), '[]')
      from (
        select a.*, t.name, t.region, t.distance_km, coalesce(t.trailhead::geometry, st_startpoint(t.path::geometry)) as at
        from (
          select h.trail_id, count(distinct h.user_id) as people, count(*) as hikes
          from public.club_hikes h join public.club_shares s on s.club_id = h.club_id and s.user_id = h.user_id and s.trails
          where h.club_id = c.id and h.trail_id is not null and h.hiked_at >= from_at and h.shows_at <= now()
          group by h.trail_id having count(distinct h.user_id) >= floor_trail
          order by 2 desc, 3 desc limit 150
        ) a join public.trails t on t.id = a.trail_id
      ) x
    ))
    || case when mine is null then '{}'::jsonb else jsonb_build_object(
      -- False until the club's first hike shows, so a new club gets a start, not zeros.
      'started', exists (select 1 from public.club_hikes h join public.club_shares s on s.club_id = h.club_id and s.user_id = h.user_id and s.named
          where h.club_id = c.id and h.shows_at <= now())
        or exists (select 1 from apex_private.club_counted(c.id, '-infinity', 'infinity', true)),
      'share', (select to_jsonb(s) - 'club_id' - 'user_id' - 'updated_at' from public.club_shares s where s.club_id = c.id and s.user_id = auth.uid()),
      'mine', (
        select jsonb_build_object('hikes', count(*), 'km', coalesce(sum(h.km), 0), 'gain_m', coalesce(sum(h.gain_m), 0),
          'waiting', count(*) filter (where h.shows_at > now()))
        from public.club_hikes h where h.club_id = c.id and h.user_id = auth.uid() and h.hiked_at >= from_at
      ),
      -- The rankings' own rule: a trail needs 3 people besides you, and shows no names.
      'favorites', (
        select coalesce(jsonb_agg(b order by b.place), '[]') from apex_private.trail_board(
          array(select s.user_id from public.club_shares s where s.club_id = c.id and s.trails), 3) b
      ),
      'recent', (
        select coalesce(jsonb_agg(r order by r.day desc, r.display_name), '[]') from (
          -- The day only: never the hour someone was out.
          select p.display_name, p.username, p.avatar_path, t.name as trail, h.trail_id, h.km, h.gain_m, (h.hiked_at at time zone c.time_zone)::date as day
          from public.club_hikes h
          join public.club_shares s on s.club_id = h.club_id and s.user_id = h.user_id and s.named and s.trails
          join public.profiles p on p.id = h.user_id
          join public.trails t on t.id = h.trail_id
          where h.club_id = c.id and h.log_id is not null and h.shows_at <= now() and not apex_private.blocked_between(auth.uid(), h.user_id)
          order by h.hiked_at desc limit 12
        ) r
      )) end;
end;
$$;

-- The board, for members: people who show their name, and you.
-- metric: gain_m | km | hikes | trails
create or replace function public.club_board(p_club uuid, p_period text default 'month', p_metric text default 'gain_m')
returns table (place integer, user_id uuid, username text, display_name text, avatar_path text, gain_m integer, km numeric, hikes integer, trails integer, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with sums as (
    select h.user_id, sum(h.gain_m)::integer as gain_m, sum(h.km) as km, count(*)::integer as hikes, count(distinct h.trail_id)::integer as trails
    from public.clubs c
    join public.club_hikes h on h.club_id = c.id
    join public.club_shares s on s.club_id = h.club_id and s.user_id = h.user_id
    where c.id = p_club and apex_private.club_role(p_club) is not null
      and (s.named or s.user_id = auth.uid())
      and h.hiked_at >= apex_private.club_since(c.time_zone, p_period) and h.shows_at <= now()
      and not apex_private.blocked_between(auth.uid(), h.user_id)
    group by h.user_id
  )
  select rank() over (order by case p_metric when 'km' then x.km when 'hikes' then x.hikes when 'trails' then x.trails else x.gain_m end desc)::integer,
    p.id, p.username, p.display_name, p.avatar_path, x.gain_m, x.km, x.hikes, x.trails, p.id = auth.uid()
  from sums x join public.profiles p on p.id = x.user_id
  -- A confirmed club hike has no distance or climb, so it earns no place there.
  where case p_metric when 'hikes' then true when 'trails' then x.trails > 0 when 'km' then x.km > 0 else x.gain_m > 0 end
  order by 1, p.display_name, p.id
  limit 100
$$;

-- ---------------------------------------------------------------------------
-- Pictures: anyone can load one by its random name; admins add and remove.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-images', 'club-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
-- A made-up name and at most 20 files a club: enough for a cover and a logo
-- and changing your mind, not for keeping other pictures here.
create or replace function public.can_add_club_image(p_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' and public.can_edit_club(split_part(p_name, '/', 1))
    and (select count(*) from storage.objects o where o.bucket_id = 'club-images' and o.name like split_part(p_name, '/', 1) || '/%') < 20
$$;
drop policy if exists club_images_insert on storage.objects;
create policy club_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'club-images' and public.can_add_club_image(name));
drop policy if exists club_images_select on storage.objects;
create policy club_images_select on storage.objects for select to authenticated
  using (bucket_id = 'club-images' and public.can_edit_club((storage.foldername(name))[1]));
drop policy if exists club_images_delete on storage.objects;
create policy club_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'club-images' and public.can_edit_club((storage.foldername(name))[1]));

-- ---------------------------------------------------------------------------
-- Grants. Live gives every new function to everyone, so take it all back first.
-- ---------------------------------------------------------------------------
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'apex_private' and p.proname in ('club_role', 'need_club_admin', 'sync_club_hikes', 'hike_to_clubs', 'save_club_share', 'club_keeps_owner', 'live_invite', 'club_since', 'club_totals', 'club_counted', 'about'))
       or (n.nspname = 'public' and p.proname in ('can_edit_club', 'club_slug_free', 'create_club', 'update_club', 'delete_club', 'create_club_invite', 'revoke_club_invite',
         'club_invites_list', 'club_invite', 'join_club', 'leave_club', 'set_club_share', 'set_club_imports', 'can_add_club_image', 'keep_hike_from_clubs', 'club_people', 'club_waiting', 'answer_club_request',
         'set_club_role', 'remove_from_club', 'my_clubs', 'club_page', 'club_board'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if f::text !~ '^apex_private\.' then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
-- Signed out: a public club's page, and what an invite link is for.
grant execute on function public.club_page(text, text) to anon;
grant execute on function public.club_invite(text) to anon;
