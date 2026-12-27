-- 070: replies to comments and likes on comments, on hikes and Switchback posts.
-- Safe to run more than once. Needs 040 (game posts). Doesn't need 066 to 069.
--
-- Installed apps keep working: nothing they call is removed. They read replies
-- as ordinary comments, and never hear about likes on comments, which they
-- can't show (my_notifications and unread_notification_count leave those out).
-- The new app calls my_activity and unread_activity_count instead.
--
-- Threads are one level deep. A reply to a reply joins the same thread, and
-- reply_to_user remembers who it answers, so that person hears about it.

-- ---------------------------------------------------------------------------
-- 1. Replies
-- ---------------------------------------------------------------------------
-- Deleting a comment takes its replies with it.
alter table public.post_comments
  add column if not exists parent_id uuid references public.post_comments (id) on delete cascade,
  add column if not exists reply_to_user uuid;
create index if not exists post_comments_parent_idx on public.post_comments (parent_id) where parent_id is not null;

alter table public.daily_result_comments
  add column if not exists parent_id uuid references public.daily_result_comments (id) on delete cascade,
  add column if not exists reply_to_user uuid;
create index if not exists daily_result_comments_parent_idx on public.daily_result_comments (parent_id) where parent_id is not null;
grant insert (parent_id) on public.daily_result_comments to authenticated;

-- The parent must be on the same post, and not across a block. The app sends
-- the comment that was tapped; the thread's top comment is worked out here.
-- reply_to_user is always set here, never taken from the app.
create or replace function apex_private.place_post_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tapped public.post_comments%rowtype;
begin
  new.reply_to_user := null;
  if new.parent_id is null then return new; end if;
  select * into tapped from public.post_comments c where c.id = new.parent_id and c.post_id = new.post_id;
  if not found or apex_private.blocked_between(new.user_id, tapped.user_id) then
    raise exception 'That comment isn''t there anymore';
  end if;
  new.reply_to_user := tapped.user_id;
  new.parent_id := coalesce(tapped.parent_id, tapped.id);
  return new;
end;
$$;

create or replace function apex_private.place_game_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tapped public.daily_result_comments%rowtype;
begin
  new.reply_to_user := null;
  if new.parent_id is null then return new; end if;
  select * into tapped from public.daily_result_comments c
  where c.id = new.parent_id and c.owner_id = new.owner_id and c.game = new.game and c.puzzle_date = new.puzzle_date;
  if not found or apex_private.blocked_between(new.user_id, tapped.user_id) then
    raise exception 'That comment isn''t there anymore';
  end if;
  new.reply_to_user := tapped.user_id;
  new.parent_id := coalesce(tapped.parent_id, tapped.id);
  return new;
end;
$$;
revoke all on function apex_private.place_post_reply() from public, anon, authenticated;
revoke all on function apex_private.place_game_reply() from public, anon, authenticated;

drop trigger if exists post_comments_place_reply on public.post_comments;
create trigger post_comments_place_reply before insert on public.post_comments
  for each row execute function apex_private.place_post_reply();
drop trigger if exists daily_result_comments_place_reply on public.daily_result_comments;
create trigger daily_result_comments_place_reply before insert on public.daily_result_comments
  for each row execute function apex_private.place_game_reply();

-- ---------------------------------------------------------------------------
-- 2. Likes on comments
-- ---------------------------------------------------------------------------
-- user_id points at auth.users, not profiles: a (comment_id, user_id) key with
-- a profiles link would read as a second path from comments to profiles, and
-- the installed app's "author:profiles(...)" request would start failing.
create table if not exists public.post_comment_likes (
  comment_id uuid not null references public.post_comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists post_comment_likes_user_idx on public.post_comment_likes (user_id);

create table if not exists public.daily_result_comment_likes (
  comment_id uuid not null references public.daily_result_comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists daily_result_comment_likes_user_idx on public.daily_result_comment_likes (user_id);

alter table public.post_comment_likes enable row level security;
alter table public.daily_result_comment_likes enable row level security;

-- You see and like what you can see: the lookup below runs under the comment tables' own rules.
drop policy if exists "post_comment_likes_select_visible" on public.post_comment_likes;
create policy "post_comment_likes_select_visible" on public.post_comment_likes for select to authenticated
  using (exists (select 1 from public.post_comments c where c.id = comment_id));
drop policy if exists "post_comment_likes_insert_own" on public.post_comment_likes;
create policy "post_comment_likes_insert_own" on public.post_comment_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.post_comments c where c.id = comment_id));
drop policy if exists "post_comment_likes_delete_own" on public.post_comment_likes;
create policy "post_comment_likes_delete_own" on public.post_comment_likes for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "daily_result_comment_likes_select_visible" on public.daily_result_comment_likes;
create policy "daily_result_comment_likes_select_visible" on public.daily_result_comment_likes for select to authenticated
  using (exists (select 1 from public.daily_result_comments c where c.id = comment_id));
drop policy if exists "daily_result_comment_likes_insert_own" on public.daily_result_comment_likes;
create policy "daily_result_comment_likes_insert_own" on public.daily_result_comment_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.daily_result_comments c where c.id = comment_id));
drop policy if exists "daily_result_comment_likes_delete_own" on public.daily_result_comment_likes;
create policy "daily_result_comment_likes_delete_own" on public.daily_result_comment_likes for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.post_comment_likes, public.daily_result_comment_likes from anon, authenticated;
grant select, delete on public.post_comment_likes, public.daily_result_comment_likes to authenticated;
grant insert (comment_id, user_id) on public.post_comment_likes, public.daily_result_comment_likes to authenticated;

-- Counted together with likes on posts.
drop trigger if exists post_comment_likes_rate on public.post_comment_likes;
create trigger post_comment_likes_rate before insert on public.post_comment_likes
  for each row execute function apex_private.limit_insert('like');
drop trigger if exists daily_result_comment_likes_rate on public.daily_result_comment_likes;
create trigger daily_result_comment_likes_rate before insert on public.daily_result_comment_likes
  for each row execute function apex_private.limit_insert('like');

-- ---------------------------------------------------------------------------
-- 3. Reading comments. Security invoker: the tables' own rules decide.
-- ---------------------------------------------------------------------------
create or replace function public.post_comment_list(post uuid)
returns table (
  id uuid, user_id uuid, username text, display_name text, body text, created_at timestamptz,
  parent_id uuid, like_count integer, liked boolean
)
language sql
stable
security invoker
set search_path = public
as $$
  select c.id, c.user_id, p.username, p.display_name, c.body, c.created_at, c.parent_id,
    (select count(*) from public.post_comment_likes l where l.comment_id = c.id)::integer,
    exists (select 1 from public.post_comment_likes l where l.comment_id = c.id and l.user_id = auth.uid())
  from public.post_comments c
  join public.profiles p on p.id = c.user_id
  where c.post_id = post
  order by c.created_at
  limit 200;
$$;
revoke all on function public.post_comment_list(uuid) from public, anon;
grant execute on function public.post_comment_list(uuid) to authenticated;

-- Same arguments and columns as 040, with three added at the end.
drop function if exists public.game_post_comments(uuid, text, date);
create function public.game_post_comments(owner uuid, game_name text, day date)
returns table (
  id uuid, user_id uuid, username text, display_name text, avatar_path text, body text, created_at timestamptz,
  is_mine boolean, parent_id uuid, like_count integer, liked boolean
)
language sql
stable
security invoker
set search_path = public
as $$
  select c.id, c.user_id, p.username, p.display_name, p.avatar_path, c.body, c.created_at, c.user_id = auth.uid(), c.parent_id,
    (select count(*) from public.daily_result_comment_likes l where l.comment_id = c.id)::integer,
    exists (select 1 from public.daily_result_comment_likes l where l.comment_id = c.id and l.user_id = auth.uid())
  from public.daily_result_comments c
  join public.profiles p on p.id = c.user_id
  where c.owner_id = owner and c.game = game_name and c.puzzle_date = day
  order by c.created_at
  limit 200;
$$;
revoke all on function public.game_post_comments(uuid, text, date) from public, anon;
grant execute on function public.game_post_comments(uuid, text, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. The bell: "replied to you" and "liked your comment", on hikes.
-- ---------------------------------------------------------------------------
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind = any (array['friend_request', 'friend_accepted', 'group_join', 'like', 'comment', 'passed', 'follow', 'tagged', 'reply', 'comment_like']));

-- sees_posts answers only for the caller; this asks for someone else, inside triggers only.
create or replace function apex_private.still_sees(viewer uuid, author uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select viewer = author or (
    not apex_private.blocked_between(viewer, author)
    and (
      exists (select 1 from public.follows f where f.follower_id = viewer and f.followee_id = author)
      or exists (select 1 from public.friendships f where f.status = 'accepted'
        and ((f.requester_id = viewer and f.addressee_id = author) or (f.requester_id = author and f.addressee_id = viewer)))
    )
  );
$$;
revoke all on function apex_private.still_sees(uuid, uuid) from public, anon, authenticated;

-- One row each: the person answered hears "replied", the hike's owner hears
-- "commented", and an owner who was answered hears only "replied".
create or replace function public.on_post_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid := (select user_id from public.posts where id = new.post_id);
begin
  if new.reply_to_user is not null and apex_private.still_sees(new.reply_to_user, owner) then
    perform public.notify(new.reply_to_user, 'reply', new.user_id, post => new.post_id, cmt => new.id);
  end if;
  if owner is distinct from new.reply_to_user then
    perform public.notify(owner, 'comment', new.user_id, post => new.post_id, cmt => new.id);
  end if;
  return new;
end;
$$;

create or replace function apex_private.on_post_comment_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  c record;
begin
  select pc.user_id, pc.post_id, p.user_id as owner into c
  from public.post_comments pc join public.posts p on p.id = pc.post_id
  where pc.id = new.comment_id;
  if found and apex_private.still_sees(c.user_id, c.owner) then
    perform public.notify(c.user_id, 'comment_like', new.user_id, post => c.post_id, cmt => new.comment_id,
      dedupe => 'comment_like:' || new.comment_id || ':' || new.user_id);
  end if;
  return new;
end;
$$;
revoke all on function apex_private.on_post_comment_like() from public, anon, authenticated;

drop trigger if exists post_comment_likes_notify on public.post_comment_likes;
create trigger post_comment_likes_notify after insert on public.post_comment_likes
  for each row execute function apex_private.on_post_comment_like();

create or replace function public.my_activity(max_rows integer default 50)
returns table (
  id uuid, kind text, actor_id uuid, actor_name text, actor_username text, post_id uuid, trail_name text,
  group_id uuid, group_name text, comment_body text, created_at timestamptz, is_read boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select n.id, n.kind, n.actor_id, a.display_name, a.username,
    n.post_id, t.name, n.group_id, g.name, left(c.body, 140), n.created_at, n.read_at is not null
  from public.notifications n
  join public.profiles a on a.id = n.actor_id
  left join public.posts p on p.id = n.post_id
  left join public.trails t on t.id = p.trail_id
  left join public.groups g on g.id = n.group_id
  left join public.post_comments c on c.id = n.comment_id
  where n.user_id = auth.uid()
    and not public.is_blocked_between(auth.uid(), n.actor_id)
  order by n.created_at desc
  limit least(greatest(coalesce(max_rows, 50), 1), 100);
$$;

create or replace function public.unread_activity_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer from public.notifications
  where user_id = auth.uid() and read_at is null;
$$;
revoke all on function public.my_activity(integer) from public, anon;
revoke all on function public.unread_activity_count() from public, anon;
grant execute on function public.my_activity(integer) to authenticated;
grant execute on function public.unread_activity_count() to authenticated;

-- Installed apps: a reply reads as a comment. A like on a comment is left out
-- of both, or their bell would keep a dot nothing in the list explains.
create or replace function public.my_notifications(max_rows integer default 50)
returns table (
  id uuid, kind text, actor_id uuid, actor_name text, actor_username text, post_id uuid, trail_name text,
  group_id uuid, group_name text, comment_body text, created_at timestamptz, is_read boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select n.id, case n.kind when 'reply' then 'comment' else n.kind end, n.actor_id, a.display_name, a.username,
    n.post_id, t.name, n.group_id, g.name, left(c.body, 140), n.created_at, n.read_at is not null
  from public.notifications n
  join public.profiles a on a.id = n.actor_id
  left join public.posts p on p.id = n.post_id
  left join public.trails t on t.id = p.trail_id
  left join public.groups g on g.id = n.group_id
  left join public.post_comments c on c.id = n.comment_id
  where n.user_id = auth.uid()
    and n.kind <> 'comment_like'
    and not public.is_blocked_between(auth.uid(), n.actor_id)
  order by n.created_at desc
  limit least(greatest(coalesce(max_rows, 50), 1), 100);
$$;

create or replace function public.unread_notification_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer from public.notifications
  where user_id = auth.uid() and read_at is null and kind <> 'comment_like';
$$;
