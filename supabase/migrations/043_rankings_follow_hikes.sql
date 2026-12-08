-- 043: A trail leaves your ranked list once you have no hike of it left.
--
-- Deleting your last hike of a trail used to leave its ranking behind, so the
-- trail stayed on your profile list. The app (1.0.3) now removes it too; this
-- does the same on the server, for older builds and for anyone viewing you.

create or replace function public.drop_ranking_without_hikes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.hike_logs l where l.user_id = old.user_id and l.trail_id = old.trail_id
  ) then
    delete from public.trail_rankings r where r.user_id = old.user_id and r.trail_id = old.trail_id;
  end if;
  return null;
end;
$$;

revoke all on function public.drop_ranking_without_hikes() from public, anon, authenticated;

drop trigger if exists hike_logs_drop_ranking on public.hike_logs;
create trigger hike_logs_drop_ranking
  after delete on public.hike_logs
  for each row execute function public.drop_ranking_without_hikes();

-- Rankings already left behind by a deleted hike.
delete from public.trail_rankings r
where not exists (
  select 1 from public.hike_logs l where l.user_id = r.user_id and l.trail_id = r.trail_id
);
