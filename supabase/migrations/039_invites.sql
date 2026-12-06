-- 039: invite rewards (plan docs/superpowers/plans/2026-12-06-feed-and-invites.md, Part B).
-- Safe to run more than once. Needs 010 (friends), 013/015 (blocks, notify)
-- and runs after 038 (feed).
--
-- Someone who joins through your link says who invited them (claim_inviter).
-- That makes you friends straight away, but the invite only counts toward
-- your rewards once they record a real hike: a GPS track at least 500 m
-- long, not a typed-in past hike. The count is kept here, on the server,
-- and the app only reads it (my_invite_progress). Rewards are cosmetic.

create table if not exists public.invites (
  inviter uuid not null references public.profiles (id) on delete cascade,
  -- One inviter per person, ever.
  invitee uuid not null unique references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- Set once, by the hike_logs trigger (or at claim time if they'd already
  -- recorded one). Null until then.
  counted_at timestamptz,
  check (inviter <> invitee)
);

create index if not exists invites_inviter_idx on public.invites (inviter);

alter table public.invites enable row level security;

-- Each side sees its own rows. Nobody writes directly: claim_inviter and the
-- trigger below are the only writers.
drop policy if exists "invites_select_own" on public.invites;
create policy "invites_select_own"
  on public.invites for select
  to authenticated
  using (auth.uid() = inviter or auth.uid() = invitee);

revoke all on public.invites from anon, authenticated;
grant select on public.invites to authenticated;

-- ---------------------------------------------------------------------------
-- What counts as a recorded hike: a GPS track with at least 500 m in it.
-- recorded_path is geography, so st_length is in metres.
-- ---------------------------------------------------------------------------
create or replace function apex_private.is_recorded_hike(path geography)
returns boolean
language sql
immutable
set search_path = public, extensions
as $$
  select path is not null and st_length(path) >= 500;
$$;

revoke all on function apex_private.is_recorded_hike(geography) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The invitee's first recorded hike counts the invite. Security definer: the
-- hike is uploaded as the hiker, who can't write invites, and a failure here
-- must never stop a hike from saving.
-- ---------------------------------------------------------------------------
create or replace function apex_private.count_invite_on_hike()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if apex_private.is_recorded_hike(new.recorded_path) then
    update public.invites
    set counted_at = now()
    where invitee = new.user_id and counted_at is null;
  end if;
  return null;
end;
$$;

revoke all on function apex_private.count_invite_on_hike() from public, anon, authenticated;

-- The app upserts hikes, so a track added on a later send counts too.
drop trigger if exists hike_logs_count_invite on public.hike_logs;
create trigger hike_logs_count_invite
  after insert or update of recorded_path on public.hike_logs
  for each row
  when (new.recorded_path is not null)
  execute function apex_private.count_invite_on_hike();

-- ---------------------------------------------------------------------------
-- claim_inviter: "who invited you?". Once per person, never yourself, and
-- only within 14 days of making your account. Also makes you two friends.
-- Returns 'claimed', 'already' (you've already named someone) or 'too_late'.
-- ---------------------------------------------------------------------------
create or replace function public.claim_inviter(inviter uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
  joined timestamptz;
  existing public.friendships%rowtype;
  hiked boolean;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if claim_inviter.inviter is null then raise exception 'Pick who invited you'; end if;
  if claim_inviter.inviter = uid then raise exception 'You can''t invite yourself'; end if;
  if not exists (select 1 from public.profiles where id = uid) then
    raise exception 'Pick a username first';
  end if;
  if not exists (select 1 from public.profiles where id = claim_inviter.inviter) then
    raise exception 'That person isn''t on Apex';
  end if;
  if apex_private.blocked_between(uid, claim_inviter.inviter) then
    raise exception 'You can''t add this person';
  end if;

  if exists (select 1 from public.invites i where i.invitee = uid) then return 'already'; end if;

  select u.created_at into joined from auth.users u where u.id = uid;
  if joined is null or joined < now() - interval '14 days' then return 'too_late'; end if;

  -- A hike recorded before naming them still counts.
  select exists (
    select 1 from public.hike_logs l
    where l.user_id = uid and apex_private.is_recorded_hike(l.recorded_path)
  ) into hiked;

  insert into public.invites (inviter, invitee, counted_at)
  values (claim_inviter.inviter, uid, case when hiked then now() end)
  on conflict (invitee) do nothing;
  if not found then return 'already'; end if;

  -- Friends, whichever way any earlier request went (010's one-row-per-pair rule).
  select * into existing from public.friendships f
  where (f.requester_id = uid and f.addressee_id = claim_inviter.inviter)
     or (f.requester_id = claim_inviter.inviter and f.addressee_id = uid)
  for update;

  if found then
    if existing.status <> 'accepted' then
      update public.friendships
      set status = 'accepted', accepted_at = now()
      where requester_id = existing.requester_id and addressee_id = existing.addressee_id;
    end if;
  else
    -- The inviter "asked" (they sent the link); the bell tells them you joined.
    insert into public.friendships (requester_id, addressee_id, status, accepted_at)
    values (claim_inviter.inviter, uid, 'accepted', now());
  end if;

  return 'claimed';
end;
$$;

-- ---------------------------------------------------------------------------
-- my_invite_progress: your invites, counted (they've recorded a hike) and
-- pending (joined, no hike yet), and who invited you, if anyone (the Trail
-- buddy badge). The only source the app uses for rewards.
-- ---------------------------------------------------------------------------
create or replace function public.my_invite_progress()
returns table (counted integer, pending integer, invited_by uuid)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*)::integer from public.invites i where i.inviter = auth.uid() and i.counted_at is not null),
    (select count(*)::integer from public.invites i where i.inviter = auth.uid() and i.counted_at is null),
    (select i.inviter from public.invites i where i.invitee = auth.uid())
  where auth.uid() is not null;
$$;

revoke all on function public.claim_inviter(uuid) from public, anon;
revoke all on function public.my_invite_progress() from public, anon;

grant execute on function public.claim_inviter(uuid) to authenticated;
grant execute on function public.my_invite_progress() to authenticated;
