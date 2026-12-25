-- 061: "What's the best hike in Georgia?" on hikeapex.com/georgia.
--
-- Anyone can rank the hikes they've done, without an account. One list per
-- browser, under a random token made there; ranking again replaces it. No
-- name, email or location is kept: the list, the day, and the link it came
-- from ("ig", "flyer"). To stop one connection stuffing the board, today's
-- new lists are counted per scrambled address (never next to the lists, and
-- the scrambling key and counts are deleted the next day).
--
--   submit_ballot   saves or replaces a list. Only trails on the board count.
--   ballot_results  how often each trail beats the others, once 10 lists are in.
--   claim_ballot    a signed-in hiker brought this list into Apex. Only counted.
--
-- Read it with supabase/checks/georgia_ranking.sql.
-- To take it out: drop function public.submit_ballot(text, text, uuid[], uuid[], text);
--   drop function public.ballot_results(text); drop function public.claim_ballot(text);
--   drop table public.trail_ballots; drop table public.ballot_trails;
--   drop table public.ballot_limits; drop table public.ballot_keys;

-- Two of Georgia's best-known hikes that the bulk catalog missed. Distances
-- from Georgia State Parks (about 2 and 2.5 miles). No route line until one is
-- recorded, as with Edge of the World (049).
insert into public.trails (id, name, region, state, distance_km, elevation_profile, source, trailhead)
values
  ('3f6d2b1e-58c4-4a7f-9b0d-6e1c2a9f4d71', 'Tallulah Gorge: Hurricane Falls Loop', 'Tallulah Falls, GA', 'GA', 3.2,
   '[]'::jsonb, 'catalog', st_setsrid(st_makepoint(-83.3905, 34.7398), 4326)),
  ('8c2e7a45-1d3b-4f96-a5e8-0b7d9c3f6a12', 'Providence Canyon Loop', 'Lumpkin, GA', 'GA', 4.0,
   '[]'::jsonb, 'catalog', st_setsrid(st_makepoint(-84.9212, 32.0684), 4326))
on conflict (id) do nothing;

create table if not exists public.ballot_trails (
  board text not null,
  trail_id uuid not null,
  primary key (board, trail_id)
);

insert into public.ballot_trails (board, trail_id) values
  ('georgia', '9be91fd0-a6bf-4081-b384-014699461e57'), -- Blood Mountain
  ('georgia', '169e2460-6ca7-5d11-a2fa-ba0c1fb9d219'), -- Raven Cliffs
  ('georgia', '4c955d6d-98d1-564d-a268-eccbb36df46f'), -- Mount Yonah
  ('georgia', '3f6d2b1e-58c4-4a7f-9b0d-6e1c2a9f4d71'), -- Tallulah Gorge
  ('georgia', 'a00fe9e9-4a7e-5c72-99b8-08fb2dce276d'), -- Stone Mountain walk-up
  ('georgia', '443d5835-3741-5ea7-bba6-1942c2383503'), -- Kennesaw Mountain
  ('georgia', '74f63342-24f6-5946-ab46-05571bb10e7e'), -- Cloudland Canyon
  ('georgia', '39e701fa-0d73-5a9f-8276-19fa29c6d4c2'), -- Panther Creek
  ('georgia', '784d4998-b98a-5330-8552-28924e588722'), -- East Palisades
  ('georgia', 'e21bc39f-8717-59cb-9c6f-ec2192c6ed18'), -- Sweetwater Creek
  ('georgia', '8c2e7a45-1d3b-4f96-a5e8-0b7d9c3f6a12'), -- Providence Canyon
  ('georgia', '5a210b41-b0a7-5123-b7a8-ba1b93c68af9'), -- Vickery Creek
  ('georgia', 'a52daec3-4e1f-5568-b627-f77726fb8cbe'), -- Rabun Bald
  ('georgia', 'c7e1d4a2-3b5f-4e8a-9d61-2f0b7a4c8e15'), -- Edge of the World
  ('georgia', 'f674894c-8767-557f-8e6a-49a71c636413'), -- DeSoto Falls
  ('georgia', 'f78b4103-4732-5f29-ae15-e98530179671')  -- Cochran Shoals
on conflict do nothing;

create table if not exists public.trail_ballots (
  token text primary key check (token ~ '^[0-9a-f]{32}$'),
  board text not null,
  -- Best first.
  ranked uuid[] not null check (cardinality(ranked) between 2 and 16),
  -- Hiked, but below everything in ranked. In no order.
  rest uuid[] not null default '{}' check (cardinality(rest) <= 16),
  source text check (source ~ '^[a-z0-9-]{1,20}$'),
  on_day date not null default current_date,
  claimed_by uuid references auth.users (id) on delete set null,
  claimed_on date
);
create index if not exists trail_ballots_day on public.trail_ballots (on_day);
create index if not exists trail_ballots_claimed on public.trail_ballots (claimed_by) where claimed_by is not null;

create table if not exists public.ballot_keys (
  on_day date primary key,
  key uuid not null default gen_random_uuid()
);
create table if not exists public.ballot_limits (
  on_day date not null,
  who text not null,
  n integer not null default 1,
  primary key (on_day, who)
);

-- Nobody reads or writes these directly; only the functions below do.
alter table public.ballot_trails enable row level security;
alter table public.trail_ballots enable row level security;
alter table public.ballot_keys enable row level security;
alter table public.ballot_limits enable row level security;
revoke all on public.ballot_trails from public, anon, authenticated;
revoke all on public.trail_ballots from public, anon, authenticated;
revoke all on public.ballot_keys from public, anon, authenticated;
revoke all on public.ballot_limits from public, anon, authenticated;

-- True once the list is counted. False when it isn't taken.
create or replace function public.submit_ballot(p_board text, p_token text, p_ranked uuid[], p_rest uuid[] default '{}', p_source text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  everything uuid[] := coalesce(p_ranked, '{}') || coalesce(p_rest, '{}');
  src text := case when p_source ~ '^[a-z0-9-]{1,20}$' then p_source end;
  headers jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  ip inet;
  address text;
  today_key uuid;
  used integer;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then return false; end if;
  if cardinality(coalesce(p_ranked, '{}')) not between 2 and 16 or cardinality(everything) > 16 then return false; end if;
  -- Every trail is on this board, and none is there twice.
  if (select count(distinct e.id) from unnest(everything) as e(id)
      join public.ballot_trails b on b.trail_id = e.id and b.board = p_board) <> cardinality(everything) then
    return false;
  end if;
  -- Open to anyone, so new lists are limited: 300 a day from one connection
  -- (a campus or a dorm shares one), and 5000 in all as a backstop. Changing a
  -- list you already sent always works.
  if not exists (select 1 from public.trail_ballots t where t.token = p_token) then
    if (select count(*) from public.trail_ballots t where t.on_day = current_date) >= 5000 then return false; end if;
    delete from public.ballot_limits l where l.on_day < current_date;
    delete from public.ballot_keys k where k.on_day < current_date;
    insert into public.ballot_keys (on_day) values (current_date) on conflict do nothing;
    select k.key into today_key from public.ballot_keys k where k.on_day = current_date;
    -- Cloudflare's own header; callers can't set it. The other is a fallback.
    -- One IPv6 connection has endless addresses, so it's counted by its /64.
    begin
      ip := btrim(coalesce(headers ->> 'cf-connecting-ip', split_part(headers ->> 'x-forwarded-for', ',', 1)))::inet;
      if ip << '::ffff:0:0/96'::inet then ip := split_part(host(ip), ':', 4)::inet; end if;
      address := coalesce(host(network(set_masklen(ip, case when family(ip) = 6 then 64 else 32 end))), 'unknown');
    exception when others then
      address := 'unknown';
    end;
    insert into public.ballot_limits as l (on_day, who)
    values (current_date, encode(sha256(convert_to(today_key::text || address, 'UTF8')), 'hex'))
    on conflict (on_day, who) do update set n = l.n + 1
    returning l.n into used;
    if used > 300 then return false; end if;
  end if;
  insert into public.trail_ballots (token, board, ranked, rest, source)
  values (p_token, p_board, p_ranked, coalesce(p_rest, '{}'), src)
  on conflict (token) do update
    set ranked = excluded.ranked, rest = excluded.rest
    where public.trail_ballots.board = excluded.board;
  return found;
end;
$$;

-- Each list is a set of "this one beat that one" pairs. A trail's score is the
-- share of its pairs it won, pulled toward even until it has enough of them, so
-- one fan of a quiet trail can't put it first. Nothing but the count until 10
-- lists are in.
create or replace function public.ballot_results(p_board text)
returns table (trail_id uuid, score integer, votes integer, place integer, ballots integer)
language sql
stable
security definer
set search_path = ''
as $$
  with lists as (
    select t.token, t.ranked, t.rest from public.trail_ballots t where t.board = p_board
  ),
  total as (select count(*)::integer as n from lists),
  spots as (
    select l.token, r.id, r.n::integer as spot from lists l, unnest(l.ranked) with ordinality as r(id, n)
    union all
    select l.token, r.id, 1000 from lists l, unnest(l.rest) as r(id)
  ),
  pairs as (
    select a.id as winner, b.id as loser
    from spots a join spots b on b.token = a.token and a.spot < b.spot
  ),
  tally as (
    select x.id, sum(x.won)::numeric as won, count(*)::numeric as games
    from (select winner as id, 1 as won from pairs union all select loser, 0 from pairs) x
    group by x.id
  ),
  scored as (
    select b.trail_id as id,
      (coalesce(t.won, 0) + 5) / (coalesce(t.games, 0) + 10) as share,
      (select count(*)::integer from spots s where s.id = b.trail_id) as votes
    from public.ballot_trails b left join tally t on t.id = b.trail_id
    where b.board = p_board
  )
  select s.id, round(100 * s.share)::integer, s.votes,
    (row_number() over (order by s.share desc, s.votes desc, s.id))::integer, total.n
  from scored s, total
  where total.n >= 10 and s.votes > 0
  union all
  select null, null, null, null, total.n from total where total.n < 10
  order by 4 nulls last;
$$;

-- The first account to open a list owns it. No answer either way.
create or replace function public.claim_ballot(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.trail_ballots t
  set claimed_by = auth.uid(), claimed_on = current_date
  where t.token = p_token and t.claimed_by is null and auth.uid() is not null;
$$;

revoke all on function public.submit_ballot(text, text, uuid[], uuid[], text) from public;
revoke all on function public.ballot_results(text) from public;
revoke all on function public.claim_ballot(text) from public, anon;
grant execute on function public.submit_ballot(text, text, uuid[], uuid[], text) to anon, authenticated;
grant execute on function public.ballot_results(text) to anon, authenticated;
grant execute on function public.claim_ballot(text) to authenticated;
