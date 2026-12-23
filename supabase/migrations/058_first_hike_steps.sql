-- 058: count where new hikers stop on the way to their first ranked hike.
-- One row per install per step. The id is random and made on the phone; no
-- account, trail, place or time of day is kept, only the day.
--
-- Read it with supabase/checks/first_hike_steps.sql.
-- To take it out: drop function public.count_first_hike_step(uuid, text);
--                 drop table public.first_hike_steps;

create table if not exists public.first_hike_steps (
  install_id uuid not null,
  step text not null check (step in ('opened', 'setup_done', 'log_started', 'hike_saved', 'hike_ranked')),
  on_day date not null default current_date,
  primary key (install_id, step)
);

create index if not exists first_hike_steps_day on public.first_hike_steps (on_day);

-- Nobody reads or writes the table from the app; only the function below adds to it.
alter table public.first_hike_steps enable row level security;
revoke all on public.first_hike_steps from public, anon, authenticated;

-- True once the step is counted (again is fine). False when it isn't taken.
create or replace function public.count_first_hike_step(p_install uuid, p_step text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_install is null or p_step is null
    or p_step not in ('opened', 'setup_done', 'log_started', 'hike_saved', 'hike_ranked') then
    return false;
  end if;
  -- Setup runs before sign-in, so anyone can call this. A cap keeps junk from filling the table.
  if (select count(*) from public.first_hike_steps where on_day = current_date) >= 20000 then
    return false;
  end if;
  insert into public.first_hike_steps (install_id, step) values (p_install, p_step)
  on conflict (install_id, step) do nothing;
  return true;
end;
$$;

revoke all on function public.count_first_hike_step(uuid, text) from public;
grant execute on function public.count_first_hike_step(uuid, text) to anon, authenticated;
