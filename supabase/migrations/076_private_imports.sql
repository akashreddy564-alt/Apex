-- 076: hikes someone brings in from a file, for themselves only.
--
-- The file is read in the browser and never sent. What arrives is a short
-- summary the person has looked over: a name, a day, a distance, a climb. No
-- track, start point, time of day, waypoint or note, so none can be kept.
--
-- They live in their own table, not in hike_logs. Feeds, boards, streaks,
-- alerts, challenges and the phones' sync all read hike_logs, so none of them
-- can see an import. The one way across is rank_import, when its owner asks: that
-- logs a hike with no track, which boards and notices skip, and posts nothing.
-- A planned route in a file is kept as a plan, never as a hike that happened.
--
-- Saving is safe to repeat: each activity has a fingerprint made on the device,
-- and the same one is refused. The same hike from another app, or already in
-- Apex, has another fingerprint, so those are pointed out and the person decides.
--
-- Safe to run more than once. Needs 074. To take it out: drop the functions and
-- the table.

insert into apex_private.rate_limits (action, max_count) values ('import_save', 300) on conflict (action) do nothing;

create table if not exists public.hike_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  provider text not null check (provider in ('alltrails', 'garmin', 'gaia', 'hiiker', 'strava', 'apple', 'other')),
  -- hike: it happened. plan: a route someone drew.
  kind text not null check (kind in ('hike', 'plan')),
  title text not null check (char_length(title) between 1 and 80 and title !~ '[[:cntrl:]]'),
  -- The day, as the person confirmed it. Null when the file didn't say and they didn't either.
  hiked_on date check (hiked_on between '1980-01-01' and '2200-01-01'),
  distance_m numeric(9, 2) not null check (distance_m between 50 and 9999000),
  gain_m numeric(8, 2) check (gain_m between 0 and 100000),
  -- A catalog trail the person picked. Never guessed.
  trail_id uuid references public.trails (id) on delete set null,
  -- The hike they made from this one to rank it, so it counts once.
  log_id uuid unique references public.hike_logs (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, fingerprint),
  check (kind = 'hike' or (hiked_on is null and log_id is null))
);
create index if not exists hike_imports_mine on public.hike_imports (user_id, hiked_on desc nulls last, id);
create index if not exists hike_imports_trail on public.hike_imports (trail_id);
alter table public.hike_imports enable row level security;
revoke all on public.hike_imports from public, anon, authenticated;
grant select on public.hike_imports to authenticated;
drop policy if exists hike_imports_own on public.hike_imports;
create policy hike_imports_own on public.hike_imports for select to authenticated using (user_id = (select auth.uid()));

create or replace function apex_private.catalog_trail(t uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$ select r.id from public.trails r where r.id = t and r.source = 'catalog' $$;

-- Hikes of this person's that could be the same one: the same day, give or take
-- one for time zones, and about as long.
create or replace function apex_private.like_hikes(person uuid, on_day date, long_m numeric)
returns table (kind text, id uuid, title text, hiked_on date, distance_m numeric)
language sql stable security definer set search_path = public, extensions
as $$
  select 'import', i.id, i.title, i.hiked_on, i.distance_m from public.hike_imports i
  where i.user_id = person and i.kind = 'hike' and i.hiked_on between on_day - 1 and on_day + 1
    and abs(i.distance_m - long_m) <= greatest(500, long_m * 0.1)
  union all
  select 'apex', x.id, x.name, x.on_day, x.m from (
    select l.id, t.name, (l.created_at at time zone 'UTC')::date as on_day,
      coalesce(round((st_length(l.recorded_path))::numeric, 2), l.distance_km * 1000) as m
    from public.hike_logs l join public.trails t on t.id = l.trail_id
    where l.user_id = person and not l.date_unknown and l.created_at >= on_day - 2 and l.created_at < on_day + 3) x
  where x.on_day between on_day - 1 and on_day + 1 and (x.m is null or abs(x.m - long_m) <= greatest(500, long_m * 0.1))
$$;

-- Up to 50 at a time: [{"fingerprint", "provider", "kind", "title", "hiked_on",
-- "distance_m", "gain_m", "trail_id", "keep_both"}]. Each answers
-- added | already | like (with what it's like) | invalid. One bad row never stops the rest.
create or replace function public.save_imports(p_rows jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := apex_private.need_account();
  r jsonb;
  answers jsonb := '[]';
  how text;
  twin jsonb;
  day date;
  meters numeric;
  new_id uuid;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 50 then raise exception 'Send up to 50 hikes at a time'; end if;
  perform apex_private.hit('import_save');
  -- Two tabs saving the same file take turns.
  perform pg_advisory_xact_lock(hashtext('import:' || uid::text));
  if (select count(*) from public.hike_imports i where i.user_id = uid) + jsonb_array_length(p_rows) > 10000 then raise exception 'One account can hold 10,000 imported hikes'; end if;
  for r in select e from jsonb_array_elements(p_rows) e loop
    how := 'invalid'; twin := null; new_id := null;
    begin
      select i.id into new_id from public.hike_imports i where i.user_id = uid and i.fingerprint = r ->> 'fingerprint';
      if found then how := 'already';
      else
        day := case when r ->> 'kind' = 'hike' then (r ->> 'hiked_on')::date end;
        meters := round((r ->> 'distance_m')::numeric, 2);
        -- Tomorrow is today somewhere.
        if day > current_date + 1 then raise exception 'not yet'; end if;
        if day is not null and not coalesce((r ->> 'keep_both')::boolean, false) then
          select to_jsonb(l) - 'id' into twin from apex_private.like_hikes(uid, day, meters) l limit 1;
        end if;
        if twin is not null then how := 'like';
        else
          insert into public.hike_imports (user_id, fingerprint, provider, kind, title, hiked_on, distance_m, gain_m, trail_id)
          values (uid, r ->> 'fingerprint', r ->> 'provider', r ->> 'kind', coalesce(nullif(apex_private.one_line(r ->> 'title', 80), ''), 'Imported hike'), day, meters,
            round((r ->> 'gain_m')::numeric, 2), apex_private.catalog_trail((r ->> 'trail_id')::uuid))
          returning id into new_id;
          how := 'added';
        end if;
      end if;
    exception when others then how := 'invalid'; new_id := null; twin := null;
    end;
    answers := answers || jsonb_build_object('fingerprint', r ->> 'fingerprint', 'status', how, 'id', new_id, 'like', twin);
  end loop;
  return answers;
end;
$$;

create or replace function public.change_import(p_import uuid, p jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform apex_private.need_account();
  if (p ->> 'hiked_on')::date > current_date + 1 then raise exception 'Pick a day that has happened'; end if;
  update public.hike_imports i set
    title = case when p ? 'title' then coalesce(nullif(apex_private.one_line(p ->> 'title', 80), ''), i.title) else i.title end,
    hiked_on = case when p ? 'hiked_on' and i.kind = 'hike' then (p ->> 'hiked_on')::date else i.hiked_on end,
    -- Once it's been ranked, its trail is settled.
    trail_id = case when p ? 'trail_id' and i.log_id is null then apex_private.catalog_trail((p ->> 'trail_id')::uuid) else i.trail_id end
  where i.id = p_import and i.user_id = auth.uid();
  if not found then raise exception 'That isn''t one of your imports'; end if;
end;
$$;

-- Adds an import to its owner's hikes so they can rank its trail: one logged
-- hike with the import's day, distance and climb, and never a feed post. Both
-- happen or neither does. Asking again gives back the same hike.
-- p_at is noon that day where they are; the day itself comes from the import.
create or replace function public.rank_import(p_import uuid, p_log uuid, p_at timestamptz)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare it public.hike_imports%rowtype;
begin
  perform apex_private.need_account();
  select i.* into it from public.hike_imports i where i.id = p_import and i.user_id = auth.uid() for update;
  if not found or it.kind <> 'hike' then raise exception 'That isn''t one of your hikes'; end if;
  if it.log_id is not null then return it.log_id; end if;
  if apex_private.catalog_trail(it.trail_id) is null then raise exception 'Pick its trail first, in My hikes on the website'; end if;
  if it.hiked_on is not null and p_at::date not between it.hiked_on - 1 and it.hiked_on + 1 then raise exception 'The day doesn''t match'; end if;
  insert into public.hike_logs (id, user_id, trail_id, duration_seconds, distance_km, elevation_gain_m, created_at, date_unknown)
    values (p_log, auth.uid(), it.trail_id, 0, round(it.distance_m / 1000, 2), round(it.gain_m), least(p_at, now()), it.hiked_on is null);
  update public.hike_imports i set log_id = p_log where i.id = p_import;
  return p_log;
end;
$$;

-- Deleting works whether or not the feature is on. Null deletes them all.
create or replace function public.delete_imports(p_import uuid default null)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare gone integer;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from public.hike_imports i where i.user_id = auth.uid() and (p_import is null or i.id = p_import);
  get diagnostics gone = row_count;
  return gone;
end;
$$;

select apex_private.close_functions(array['catalog_trail', 'like_hikes', 'save_imports', 'change_import', 'rank_import', 'delete_imports']);
