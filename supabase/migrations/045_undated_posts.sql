-- A hike logged without a day still posts, so your Hikes match your Log.
-- Its post has no hiked_at, and the feed shows no date for it.
alter table public.posts alter column hiked_at drop not null;

-- An undated hike is a past hike too ("logged a past hike at ...").
do $$
declare fn regprocedure;
begin
  foreach fn in array array['public.feed_posts(timestamptz, integer, uuid)'::regprocedure, 'public.person_posts(uuid, timestamptz, integer)'::regprocedure]
  loop
    execute replace(
      pg_get_functiondef(fn),
      'l.recorded_path is null and p.hiked_at < p.created_at - interval ''1 day''',
      'l.recorded_path is null and (p.hiked_at is null or p.hiked_at < p.created_at - interval ''1 day'')'
    );
  end loop;
end $$;
