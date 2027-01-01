\set ON_ERROR_STOP 1
create schema t;
grant usage on schema t to public;
-- Act as someone, the way the API does. `null` is a signed-out visitor.
create function t.as_user(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(who::text, ''), false);
  perform set_config('role', case when who is null then 'anon' else 'authenticated' end, false);
end $$;
create function t.eq(got anyelement, want anyelement, what text) returns void language plpgsql as $$
begin if got is distinct from want then raise exception '% : got %, want %', what, got, want; end if; end $$;
create function t.ok(got boolean, what text) returns void language plpgsql as $$
begin if got is not true then raise exception 'not true: %', what; end if; end $$;
-- The statement must be refused, with this text in the message.
create function t.refused(sql text, why text) returns void language plpgsql as $$
begin
  begin execute sql;
  exception when others then
    if position(lower(why) in lower(sqlerrm)) = 0 then raise exception 'refused for another reason: % (wanted %)', sqlerrm, why; end if;
    return;
  end;
  raise exception 'should have been refused: %', sql;
end $$;
create function t.person(n integer, uname text) returns uuid language plpgsql security definer as $$
declare u uuid := ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid;
begin
  insert into auth.users (id, email, email_confirmed_at) values (u, uname || '@example.test', now());
  insert into public.profiles (id, username, display_name, terms_accepted_at, terms_version) values (u, uname, initcap(uname), now(), 'test');
  return u;
end $$;
