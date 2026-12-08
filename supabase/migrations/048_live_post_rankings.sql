-- 048: posts show the hike's ranking as it is now, scores are always worked
-- out from the order, and you can see who liked a post.
--
-- 1. Scores come from position, the way the app's bandScore does it, after
--    every change to a hiker's rankings. Before this the server kept whatever
--    score the phone last managed to send, so it drifted from the Log tab.
-- 2. feed_posts and person_posts read the current ranking (bucket, score,
--    place on the list and neighbours) instead of the copy saved at post time.
-- 3. post_likers lists who liked a post you can see.

create or replace function apex_private.rescore_rankings(uid uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.trail_rankings as ranking
  set score = scored.score
  from (
    select
      id,
      least(hi, greatest(lo, round((hi - ((idx + 0.5) * (hi - lo)) / cnt) * 100) / 100)) as score
    from (
      select
        id,
        (row_number() over (partition by user_id, hike_type, bucket order by position collate "C", id) - 1)::numeric as idx,
        count(*) over (partition by user_id, hike_type, bucket)::numeric as cnt,
        case bucket when 'loved' then 7 when 'fine' then 4 else 0 end::numeric as lo,
        case bucket when 'loved' then 10 when 'fine' then 6.99 else 3.99 end::numeric as hi
      from public.trail_rankings
      where user_id = uid
    ) ranked
  ) scored
  where ranking.id = scored.id
    and ranking.score is distinct from scored.score;
$$;
revoke all on function apex_private.rescore_rankings(uuid) from public, anon, authenticated;

create or replace function apex_private.rescore_after_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform apex_private.rescore_rankings(coalesce(new.user_id, old.user_id));
  return null;
end;
$$;

drop trigger if exists trail_rankings_rescore on public.trail_rankings;
create trigger trail_rankings_rescore
  after insert or update of bucket, position, hike_type or delete on public.trail_rankings
  for each row
  when (pg_trigger_depth() < 1)
  execute function apex_private.rescore_after_change();

-- Everyone's scores, from their order, now.
do $$
declare uid uuid;
begin
  for uid in select distinct user_id from public.trail_rankings loop
    perform apex_private.rescore_rankings(uid);
  end loop;
end $$;

-- Posts read the live ranking.
do $$
declare fn regprocedure;
declare body text;
begin
  foreach fn in array array['public.feed_posts(timestamptz, integer, uuid)'::regprocedure, 'public.person_posts(uuid, timestamptz, integer)'::regprocedure]
  loop
    body := pg_get_functiondef(fn);
    body := replace(body, 'p.bucket, p.score, p.bucket_size,', 'lr.bucket, lr.score, coalesce(lr.bucket_size, 1),');
    body := replace(body, 'p.list_rank, p.list_size,', 'lr.list_rank, lr.list_size,');
    body := replace(body, 'apex_private.trail_name_for_viewer(p.above_trail_id)', 'apex_private.trail_name_for_viewer(lr.above_trail_id)');
    body := replace(body, 'apex_private.trail_name_for_viewer(p.below_trail_id)', 'apex_private.trail_name_for_viewer(lr.below_trail_id)');
    body := replace(body, '  join public.trails t on t.id = p.trail_id
  where', '  join public.trails t on t.id = p.trail_id
  left join lateral (
    select x.bucket, x.score, x.bucket_size, x.list_rank, x.list_size, x.above_trail_id, x.below_trail_id
    from (
      select
        r.trail_id, r.bucket, r.score,
        count(*) over (partition by r.bucket)::integer as bucket_size,
        (row_number() over w)::integer as list_rank,
        count(*) over ()::integer as list_size,
        lag(r.trail_id) over w as above_trail_id,
        lead(r.trail_id) over w as below_trail_id
      from public.trail_rankings r
      where r.user_id = p.user_id and r.hike_type = ''hike''
      window w as (order by r.score desc, r.position collate "C", r.trail_id)
    ) x
    where x.trail_id = p.trail_id
  ) lr on true
  where');
    if body not like '%left join lateral%' or body like '%p.bucket, p.score%' then
      raise exception 'feed function did not match: %', fn;
    end if;
    execute body;
  end loop;
end $$;

-- Who liked a post, newest first. Only for a post you can see, and never
-- someone either of you has blocked.
create or replace function public.post_likers(post uuid)
returns table (id uuid, username text, display_name text, avatar_path text, liked_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select pr.id, pr.username, pr.display_name, pr.avatar_path, k.created_at
  from public.post_likes k
  join public.profiles pr on pr.id = k.user_id
  where auth.uid() is not null
    and k.post_id = post
    and public.can_see_post(post)
    and not public.is_blocked_between(auth.uid(), k.user_id)
  order by k.created_at desc
  limit 200;
$$;
revoke all on function public.post_likers(uuid) from public, anon;
grant execute on function public.post_likers(uuid) to authenticated;
