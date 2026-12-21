-- 056: match_contacts (055) takes a per-hiker lock before checking the
-- daily cap, so many calls sent at once can't each pass it and get around
-- the 10000-a-day limit. Nothing else changes.

create or replace function public.match_contacts(hashes text[], fresh boolean default true)
returns integer
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  wanted text[];
  used integer;
  matched integer;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  -- One lookup at a time per hiker, so parallel calls can't each pass the cap.
  perform pg_advisory_xact_lock(hashtext('match_contacts:' || uid::text));

  -- Only well-formed hashes, each once.
  select coalesce(array_agg(distinct h), '{}')
    into wanted
    from unnest(coalesce(hashes, '{}')) as t(h)
    where h ~ '^[0-9a-f]{64}$';

  if cardinality(wanted) > 2000 then
    raise exception 'too many contacts in one call' using errcode = '22023';
  end if;

  select coalesce(sum(l.hashes), 0) into used
    from public.contact_lookups l
    where l.owner_id = uid and l.at > now() - interval '24 hours';
  if used + cardinality(wanted) > 10000 then
    raise exception 'contact lookups limited, try tomorrow' using errcode = '54000';
  end if;

  insert into public.contact_lookups (owner_id, hashes) values (uid, cardinality(wanted));
  delete from public.contact_lookups where owner_id = uid and at < now() - interval '7 days';

  if fresh then
    delete from public.contact_matches where owner_id = uid;
  end if;

  with hits as (
    select u.id
    from auth.users u
    where u.id <> uid
      and u.deleted_at is null
      and (
        (u.email_confirmed_at is not null and u.email is not null and u.email <> ''
          and encode(sha256(convert_to(lower(btrim(u.email)), 'UTF8')), 'hex') = any (wanted))
        or
        (u.phone_confirmed_at is not null and u.phone is not null and u.phone <> ''
          and encode(sha256(convert_to(regexp_replace(u.phone, '\D', '', 'g'), 'UTF8')), 'hex') = any (wanted))
      )
      and exists (select 1 from public.profiles p where p.id = u.id)
      and not public.is_blocked_between(uid, u.id)
  )
  insert into public.contact_matches (owner_id, match_id)
    select uid, h.id from hits h
    on conflict do nothing;

  select count(*)::integer into matched from public.contact_matches where owner_id = uid;
  return matched;
end;
$$;

revoke all on function public.match_contacts(text[], boolean) from public, anon;
grant execute on function public.match_contacts(text[], boolean) to authenticated;
