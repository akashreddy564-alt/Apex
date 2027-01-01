-- 069: count where people stop between a club link and joining on the website.
--
-- One row per day, step and kind of page, holding a number. Nothing says who
-- was counted: no account, visitor id, club, hike, place or time of day. The
-- browser remembers what it already counted today and sends two words.
--
-- Anyone can call it, so a determined person could push a number up. It feeds
-- the owner's report and nothing in the product, so that is all they'd get.
--
-- Read it with: select * from public.web_steps order by day desc, step;
-- To take it out: drop function public.count_web_step(text, text);
--                 drop table public.web_steps;
-- Safe to run more than once. Needs nothing from 066 to 068.

create table if not exists public.web_steps (
  on_day date not null default current_date,
  step text not null check (step in ('opened', 'sign_in_started', 'account_made', 'joined', 'asked',
    'import_started', 'import_done', 'import_failed', 'back_7', 'back_30')),
  -- The kind of page: an invite, a club hike's link, a club's own page, or another.
  via text not null check (via in ('invite', 'outing', 'club', 'other')),
  n integer not null default 1 check (n > 0),
  primary key (on_day, step, via)
);

-- Nobody reads or writes the table from the site; only the function below adds to it.
alter table public.web_steps enable row level security;
revoke all on public.web_steps from public, anon, authenticated;

-- Always answers the same, whether or not it counted.
create or replace function public.count_web_step(p_step text, p_via text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_step is null or p_via is null
    or p_step not in ('opened', 'sign_in_started', 'account_made', 'joined', 'asked',
      'import_started', 'import_done', 'import_failed', 'back_7', 'back_30')
    or p_via not in ('invite', 'outing', 'club', 'other') then
    return;
  end if;
  insert into public.web_steps as w (step, via) values (p_step, p_via)
  -- Far above a real day; past it, someone is making the number up.
  on conflict (on_day, step, via) do update set n = w.n + 1 where w.n < 100000;
end;
$$;

revoke all on function public.count_web_step(text, text) from public, anon, authenticated;
grant execute on function public.count_web_step(text, text) to anon, authenticated;
