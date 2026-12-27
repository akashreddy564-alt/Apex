-- 071: blocks stay private around comments and likes. Safe to run more than once. Needs 070.
--
-- Closes three gaps, none of which the app itself ever showed:
--   1. A reply sent under someone else's name was refused with a different
--      message when that person and the comment's author had a block.
--   2. Likes from someone you blocked, or who blocked you, could be read
--      from the tables, on comments and on posts.
--   3. reply_to_user named the person answered, even across a block.
-- Installed apps never read reply_to_user, and get the same columns as before.

-- 1. A forged author gets one answer, before anything is looked up.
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
  if auth.uid() is not null and new.user_id is distinct from auth.uid() then
    raise exception 'That comment isn''t there anymore';
  end if;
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
  if auth.uid() is not null and new.user_id is distinct from auth.uid() then
    raise exception 'That comment isn''t there anymore';
  end if;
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

-- 2. Likes across a block are hidden, as comments already are.
drop policy if exists "post_comment_likes_select_visible" on public.post_comment_likes;
create policy "post_comment_likes_select_visible" on public.post_comment_likes for select to authenticated
  using (exists (select 1 from public.post_comments c where c.id = comment_id) and not public.is_blocked_between(auth.uid(), user_id));
drop policy if exists "daily_result_comment_likes_select_visible" on public.daily_result_comment_likes;
create policy "daily_result_comment_likes_select_visible" on public.daily_result_comment_likes for select to authenticated
  using (exists (select 1 from public.daily_result_comments c where c.id = comment_id) and not public.is_blocked_between(auth.uid(), user_id));
drop policy if exists "post_likes_select_visible" on public.post_likes;
create policy "post_likes_select_visible" on public.post_likes for select to authenticated
  using (public.can_see_post(post_id) and not public.is_blocked_between(auth.uid(), user_id));
drop policy if exists "daily_result_likes_select_visible" on public.daily_result_likes;
create policy "daily_result_likes_select_visible" on public.daily_result_likes for select to authenticated
  using (public.sees_posts(auth.uid(), owner_id) and not public.is_blocked_between(auth.uid(), user_id));

-- 3. Everything but reply_to_user. A column added later needs its own grant here.
revoke select on public.post_comments, public.daily_result_comments from anon, authenticated;
grant select (id, post_id, user_id, body, created_at, parent_id) on public.post_comments to authenticated;
grant select (id, owner_id, game, puzzle_date, user_id, body, created_at, parent_id) on public.daily_result_comments to authenticated;

-- The lists leave out replies whose comment you can't see. The app already hid them.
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
    and (c.parent_id is null or exists (select 1 from public.post_comments top where top.id = c.parent_id))
  order by c.created_at
  limit 200;
$$;
revoke all on function public.post_comment_list(uuid) from public, anon;
grant execute on function public.post_comment_list(uuid) to authenticated;

create or replace function public.game_post_comments(owner uuid, game_name text, day date)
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
    and (c.parent_id is null or exists (select 1 from public.daily_result_comments top where top.id = c.parent_id))
  order by c.created_at
  limit 200;
$$;
revoke all on function public.game_post_comments(uuid, text, date) from public, anon;
grant execute on function public.game_post_comments(uuid, text, date) to authenticated;
