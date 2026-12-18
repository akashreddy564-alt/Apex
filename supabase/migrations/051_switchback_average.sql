-- 051: today's average Switchback time, from everyone who finishes.
--
-- daily_results only holds times people chose to share to their feed, so an
-- average of those would be a few fast players. This keeps every signed-in
-- finish in its own private table. Nobody can read anyone else's row: the
-- only thing that comes out is the day's average, over however many have
-- finished (owner's choice, 2026-12-12: no minimum). With two finishers, each
-- can work out the other's time, though not whose it is.
--
-- Adds one table and one function; nothing the live app calls changes.

create table if not exists public.switchback_finishes (
  user_id uuid not null references auth.users (id) on delete cascade,
  puzzle_date date not null,
  seconds integer not null check (seconds between 1 and 86400),
  created_at timestamptz not null default now(),
  primary key (user_id, puzzle_date)
);
create index if not exists switchback_finishes_day on public.switchback_finishes (puzzle_date);

alter table public.switchback_finishes enable row level security;

drop policy if exists "switchback_finishes_select_own" on public.switchback_finishes;
create policy "switchback_finishes_select_own" on public.switchback_finishes
  for select to authenticated
  using (user_id = auth.uid());

-- Rows are only written by switchback_finish below.
revoke all on public.switchback_finishes from anon, authenticated;
grant select on public.switchback_finishes to authenticated;

-- Saves your finish (the first one sticks) and returns that day's average in
-- seconds, or null while you're the only one (it would just be your time). Each time counts as at most
-- 30 minutes, so a phone left open on the grid doesn't skew it. No count and
-- no names come back.
create or replace function public.switchback_finish(day date, secs integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  average integer;
begin
  if auth.uid() is null then
    raise exception 'sign in';
  end if;
  if secs is null or secs not between 1 and 86400 then
    raise exception 'seconds';
  end if;
  -- Today somewhere in the world, so nobody backfills or posts ahead.
  if day is null or day not between (now() at time zone 'utc')::date - 1 and (now() at time zone 'utc')::date + 1 then
    raise exception 'day';
  end if;

  insert into public.switchback_finishes (user_id, puzzle_date, seconds)
  values (auth.uid(), day, secs)
  on conflict (user_id, puzzle_date) do nothing;

  -- Nobody finds eight words in under 20 seconds: a faster time is a made-up
  -- call to this function, and is left out so it can't drag the average down.
  select case when count(*) >= 2 then round(avg(least(f.seconds, 1800)))::integer end
  into average
  from public.switchback_finishes f
  where f.puzzle_date = day and f.seconds >= 20;
  return average;
end;
$$;

revoke all on function public.switchback_finish(date, integer) from public, anon;
grant execute on function public.switchback_finish(date, integer) to authenticated;
