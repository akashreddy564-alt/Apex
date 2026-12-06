-- 039: invite rewards (plan docs/superpowers/plans/2026-12-06-feed-and-invites.md, Part B).
-- Safe to run more than once. Needs 010 (friends), 013/015 (blocks, notify)
-- and runs after 038 (feed).
--
-- Someone who joins through your link says who invited them (claim_inviter).
-- The invite only counts toward your rewards once they record a real hike:
-- a GPS track at least 500 m long, not a typed-in past hike. The count is
-- kept here, on the server, and the app only reads it (my_invite_progress).
-- Rewards are cosmetic.
--
-- Friends straight away only with proof you sent the link: your invite
-- token (my_invite_token), a secret carried in the link. Profile ids aren't
-- secret (username search returns them), so a claim without the token
-- only sends you a friend request; nobody becomes your friend, and sees
-- your hikes, without your say.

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
-- Invite tokens: one secret per person, put in their invite link.
-- Nobody reads the table directly.
-- ---------------------------------------------------------------------------
create table if not exists public.invite_tokens (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  created_at timestamptz not null default now()
);

alter table public.invite_tokens enable row level security;
revoke all on public.invite_tokens from anon, authenticated;

create or replace function public.my_invite_token()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
  result text;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.profiles where id = uid) then
    raise exception 'Pick a username first';
  end if;
  insert into public.invite_tokens (user_id) values (uid) on conflict (user_id) do nothing;
  select t.token into result from public.invite_tokens t where t.user_id = uid;
  return result;
end;
$$;

-- A link shared too widely: a new token, so the old link stops making friends
-- (it still works as a friend request). Friends already made stay; unfriend
-- anyone unwanted (the bell shows each one).
create or replace function public.rotate_invite_token()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
  result text;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.profiles where id = uid) then
    raise exception 'Pick a username first';
  end if;
  insert into public.invite_tokens (user_id, token)
  values (uid, encode(extensions.gen_random_bytes(12), 'hex'))
  on conflict (user_id) do update set token = excluded.token, created_at = now()
  returning token into result;
  return result;
end;
$$;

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
-- only within 14 days of making your account. With the inviter's token (from
-- their link) you become friends; without it, they get a friend request.
-- Returns 'claimed' (friends), 'requested' (invite recorded, request sent or
-- already waiting), 'already' (you've already named someone) or 'too_late'.
-- ---------------------------------------------------------------------------
create or replace function public.claim_inviter(inviter uuid, token text default null)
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
  linked boolean;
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

  -- Their link's secret: proof they meant to invite you.
  linked := claim_inviter.token is not null and exists (
    select 1 from public.invite_tokens t
    where t.user_id = claim_inviter.inviter and t.token = claim_inviter.token
  );

  -- One row per pair (010), whichever way any earlier request went.
  select * into existing from public.friendships f
  where (f.requester_id = uid and f.addressee_id = claim_inviter.inviter)
     or (f.requester_id = claim_inviter.inviter and f.addressee_id = uid)
  for update;

  if found then
    if existing.status = 'accepted' then return 'claimed'; end if;
    -- Accept only what the inviter agreed to: their link, or a request they sent you.
    if linked or existing.requester_id = claim_inviter.inviter then
      update public.friendships
      set status = 'accepted', accepted_at = now()
      where requester_id = existing.requester_id and addressee_id = existing.addressee_id;
      return 'claimed';
    end if;
    return 'requested';
  end if;

  if linked then
    -- They "asked" by sending the link; the bell tells them you joined.
    insert into public.friendships (requester_id, addressee_id, status, accepted_at)
    values (claim_inviter.inviter, uid, 'accepted', now());
    return 'claimed';
  end if;

  -- No link: an ordinary friend request for them to accept.
  insert into public.friendships (requester_id, addressee_id) values (uid, claim_inviter.inviter);
  return 'requested';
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

revoke all on function public.claim_inviter(uuid, text) from public, anon;
revoke all on function public.my_invite_progress() from public, anon;
revoke all on function public.my_invite_token() from public, anon;
revoke all on function public.rotate_invite_token() from public, anon;

grant execute on function public.claim_inviter(uuid, text) to authenticated;
grant execute on function public.my_invite_progress() to authenticated;
grant execute on function public.my_invite_token() to authenticated;
grant execute on function public.rotate_invite_token() to authenticated;
