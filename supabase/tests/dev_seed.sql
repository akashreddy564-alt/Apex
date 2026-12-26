-- A made-up club for building the website on this computer. Nobody here is real.
-- Sign in as sample1@example.test (owner) … sample26@example.test. The code is
-- printed by dev-server.mjs.
\o /dev/null
select setseed(0.42);
create temp table who (n integer, uname text, dname text);
insert into who select n, 'sample' || n, (array['Sample Aria Bell','Sample Bo','Sample Cam Diaz-Whitfield','Sample Dee','Sample Eli Moreau','Sample Fern','Sample Gus Okafor','Sample Hana','Sample Ike','Sample Jun Park','Sample Kit','Sample Lou Vandermeer','Sample Mo','Sample Nell','Sample Oz','Sample Pia','Sample Quin','Sample Ravi','Sample Sol','Sample Tess','Sample Uma','Sample Vic','Sample Wren','Sample Xan','Sample Yuki','Sample Zo'])[n]
  from generate_series(1, 26) n;
insert into auth.users (id, email, email_confirmed_at) select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, uname || '@example.test', now() from who;
insert into public.profiles (id, username, display_name, terms_accepted_at, terms_version)
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, uname, dname, now(), '2026-11-24' from who;

-- Invented trails on invented lines in empty-looking parts of a map.
create temp table lines (n integer, tname text, region text, lon float8, lat float8, reach float8, climb integer);
insert into lines values
  (1, 'Sample Bald Summit', 'Sample Forest, GA', -83.81, 34.87, 0.040, 610), (2, 'Sample Creek Falls', 'Sample Forest, GA', -83.92, 34.72, 0.022, 190),
  (3, 'Sample Ridge Loop', 'Sample Forest, GA', -84.10, 34.65, 0.055, 720), (4, 'Sample Gap to Sample Knob', 'Sample Range, GA', -83.70, 34.80, 0.048, 540),
  (5, 'Sample Gorge Rim', 'Sample State Park, GA', -83.38, 34.73, 0.030, 260), (6, 'Sample Lake Trail', 'Sample State Park, GA', -84.25, 34.76, 0.060, 90),
  (7, 'Sample Mountain Tower', 'Sample Range, GA', -83.55, 34.92, 0.035, 480), (8, 'Sample Cove Path', 'Sample Forest, GA', -84.02, 34.81, 0.018, 120),
  (9, 'Sample Overlook', 'Sample Range, NC', -83.30, 35.06, 0.050, 830), (10, 'Sample Long Trail, Section 4', 'Sample Range, NC', -83.48, 35.12, 0.090, 1240);
create function pg_temp.wiggle(lon float8, lat float8, reach float8, off float8) returns geometry language sql as $$
  select st_setsrid(st_makeline(array(select st_makepoint(lon + reach * 0.35 * sin(i / 7.0) + off, lat + reach * i / 60.0) from generate_series(0, 60) i)), 4326) $$;
insert into public.trails (id, name, region, distance_km, elevation_gain_m, source, path, trailhead, elevation_profile)
  select ('aaaaaaaa-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, tname, region, round((st_length(g::geography) / 1000)::numeric, 2), climb, 'catalog', g, st_startpoint(g),
    (select jsonb_agg(jsonb_build_object('distance_km', i / 10.0, 'elevation_m', round(500 + climb * (sin(pi() * i / 40.0) * 0.8 + 0.1 * sin(i / 2.3 + n) + 0.1)))) from generate_series(0, 40) i)
  from (select *, pg_temp.wiggle(lon, lat, reach, 0) as g from lines) l;

select t.as_user('00000000-0000-4000-8000-000000000001');
select public.create_club('sample-club', 'Sample Hiking Club', 'North Georgia', 'America/New_York');
select public.create_club('quiet-club', 'Sample Quiet Club', 'Nowhere yet', 'America/New_York');
reset role;
update public.clubs set visibility = 'public', joining = 'approval', website = 'https://example.test',
  description = 'A made-up club for building this page. Day hikes most Saturdays, one overnight a month, everyone welcome.' where slug = 'sample-club';
insert into public.club_members (club_id, user_id, role) select c.id, p.id, case when p.username = 'sample2' then 'admin' else 'member' end
  from public.clubs c, public.profiles p where c.slug = 'sample-club' and p.username in (select uname from who where n between 2 and 24);
insert into public.club_shares (club_id, user_id, hikes, named, trails, imports, delay_hours)
  select m.club_id, m.user_id, true, right(p.username, 1) <> '9', right(p.username, 1) <> '9', true, 24
  from public.club_members m join public.profiles p on p.id = m.user_id join public.clubs c on c.id = m.club_id where c.slug = 'sample-club'
  on conflict (club_id, user_id) do update set hikes = true, named = excluded.named, trails = excluded.trails, imports = true;
insert into public.club_requests (club_id, user_id, note) select c.id, p.id, 'We met on Saturday''s hike, I''d love to come again.' from public.clubs c, public.profiles p where c.slug = 'sample-club' and p.username = 'sample25';
insert into public.club_invites (club_id, code, label) select id, 'SAMPLE2345', 'Spring semester' from public.clubs where slug = 'sample-club';

insert into public.hike_logs (user_id, trail_id, duration_seconds, recorded_path, elevation_gain_m, created_at)
  select ('00000000-0000-4000-8000-' || lpad(w.n::text, 12, '0'))::uuid, ('aaaaaaaa-0000-4000-8000-' || lpad(l.n::text, 12, '0'))::uuid,
    9000, pg_temp.wiggle(l.lon, l.lat, l.reach, 0.0001), l.climb, now() - make_interval(hours => (30 + (k * 200 + random() * 190))::integer)
  from who w cross join lateral (select k from generate_series(0, 12) k where random() < 0.34 + 0.6 / (1 + w.n / 4.0)) k
  cross join lateral (select * from lines l where l.n = 1 + floor(random() * 10 * least(1, 0.4 + k.k / 12.0 + w.n * 0))::integer limit 1) l
  where w.n <= 24;
insert into public.trail_rankings (user_id, trail_id, position, score, hike_type)
  select user_id, trail_id, row_number() over (partition by user_id order by trail_id), least(10, 5 + 0.4 * right(trail_id::text, 1)::integer + random()), 'hike' from (select distinct user_id, trail_id from public.hike_logs) x;

-- Three club hikes: one open (code SAMPLEHK23), two older ones closed.
insert into public.club_invites (club_id, code, label, expires_at, outing)
  select c.id, x.code, x.title, now() + x.life, true from public.clubs c,
  (values ('SAMPLEHK23', 'Sample Saturday on the Ridge', interval '27 days'), ('SAMPLEHK24', 'Sample Sunrise at the Bald', interval '-3 days'), ('SAMPLEHK25', 'Sample Welcome Hike', interval '-20 days')) x(code, title, life) where c.slug = 'sample-club';
insert into public.club_outings (club_id, invite_id, title, trail_id, hiked_on, km, gain_m, measured)
  select i.club_id, i.id, i.label, ('aaaaaaaa-0000-4000-8000-' || lpad(x.trail::text, 12, '0'))::uuid, (now() at time zone 'America/New_York')::date - x.ago, x.km, x.gain, x.trail <> 8
  from public.club_invites i join (values ('SAMPLEHK23', 3, 3, 12.9, 720), ('SAMPLEHK24', 1, 18, 9.4, 610), ('SAMPLEHK25', 8, 40, 4.0, null)) x(code, trail, ago, km, gain) on x.code = i.code;
insert into public.club_outing_people (outing_id, user_id)
  select o.id, p.id from public.club_outings o cross join public.profiles p join public.club_members m on m.user_id = p.id and m.club_id = o.club_id
  where p.username <> 'sample4' and abs(hashtext(o.title || p.username)) % 5 < 2;
select apex_private.sync_club_hikes(s.club_id, s.user_id) from public.club_shares s;
\o
select slug, (select count(*) from public.club_hikes h where h.club_id = c.id) as hikes from public.clubs c;
