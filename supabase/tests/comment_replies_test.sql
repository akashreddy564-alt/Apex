-- 070: replies and likes on comments. ann owns the hike; bob, cat and dan follow her; eve doesn't.
\set A '''00000000-0000-4000-8000-000000000001'''
\set B '''00000000-0000-4000-8000-000000000002'''
\set C '''00000000-0000-4000-8000-000000000003'''
\set D '''00000000-0000-4000-8000-000000000004'''
\set E '''00000000-0000-4000-8000-000000000005'''
select t.person(1,'annie'), t.person(2,'bobby'), t.person(3,'cathy'), t.person(4,'danny'), t.person(5,'evelyn');
insert into public.follows (follower_id, followee_id) values (:B,:A),(:C,:A),(:D,:A);
insert into public.trails (id, name, region, distance_km, elevation_gain_m, source, path, trailhead) values
  ('10000000-0000-4000-8000-000000000001','Test Peak','Somewhere, GA',5,300,'catalog','SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)','SRID=4326;POINT(-83.9 34.7)');
insert into public.hike_logs (id, user_id, trail_id, duration_seconds) values
  ('20000000-0000-4000-8000-000000000001',:A,'10000000-0000-4000-8000-000000000001',3600),
  ('20000000-0000-4000-8000-000000000002',:A,'10000000-0000-4000-8000-000000000001',3600);
insert into public.posts (id, user_id, trail_id, bucket, hiked_at) values
  ('20000000-0000-4000-8000-000000000001',:A,'10000000-0000-4000-8000-000000000001','loved',now()),
  ('20000000-0000-4000-8000-000000000002',:A,'10000000-0000-4000-8000-000000000001','loved',now())
  on conflict do nothing;
delete from public.notifications;
\set P '''20000000-0000-4000-8000-000000000001'''
\set P2 '''20000000-0000-4000-8000-000000000002'''
\set C1 '''30000000-0000-4000-8000-000000000001'''
\set C2 '''30000000-0000-4000-8000-000000000002'''
\set C3 '''30000000-0000-4000-8000-000000000003'''

select t.as_user(:B);
insert into public.post_comments (id, post_id, user_id, body) values (:C1,:P,:B,'top');
select t.as_user(:C);
insert into public.post_comments (id, post_id, user_id, body, parent_id) values (:C2,:P,:C,'reply',:C1);
select t.as_user(:D);
-- A reply to a reply joins the thread; a forged reply_to_user is ignored.
insert into public.post_comments (id, post_id, user_id, body, parent_id, reply_to_user) values (:C3,:P,:D,'deeper',:C2,:E);
select t.eq((select parent_id from public.post_comments where id=:C3), :C1::uuid, 'one level deep');
reset role; -- 071 keeps reply_to_user from the app
select t.eq((select reply_to_user from public.post_comments where id=:C3), :C::uuid, 'answers cathy');
select t.as_user(:D);
-- Not across posts, and not for someone who can't see the hike.
select t.refused(format('insert into public.post_comments (post_id,user_id,body,parent_id) values (%L,%L,%L,%L)', :P2, :D, 'x', :C1), 'isn''t there');
select t.as_user(:E);
select t.refused(format('insert into public.post_comments (post_id,user_id,body,parent_id) values (%L,%L,%L,%L)', :P, :E, 'x', :C1), 'row-level security');
select t.refused(format('insert into public.post_comment_likes (comment_id,user_id) values (%L,%L)', :C1, :E), 'row-level security');
select t.eq((select count(*) from public.post_comment_list(:P)), 0::bigint, 'eve sees none');

-- Likes: your own only, once, and removable.
select t.as_user(:C);
insert into public.post_comment_likes (comment_id,user_id) values (:C1,:C);
insert into public.post_comment_likes (comment_id,user_id) values (:C1,:C) on conflict (comment_id,user_id) do nothing;
select t.refused(format('insert into public.post_comment_likes (comment_id,user_id) values (%L,%L)', :C1, :D), 'row-level security');
select t.eq((select like_count from public.post_comment_list(:P) where id=:C1), 1, 'one like');
select t.ok((select liked from public.post_comment_list(:P) where id=:C1), 'liked by me');
select t.as_user(:D);
delete from public.post_comment_likes where comment_id=:C1 and user_id=:C;
select t.ok(not (select liked from public.post_comment_list(:P) where id=:C1), 'not liked by dan');
select t.eq((select like_count from public.post_comment_list(:P) where id=:C1), 1, 'dan can''t remove it');

-- The bell. bob: a reply and a like. ann: three comments. cathy: a reply from dan.
select t.as_user(:B);
select t.eq((select string_agg(kind, ',' order by kind) from public.my_activity()), 'comment_like,reply', 'bob new app');
select t.eq((select string_agg(kind, ',') from public.my_notifications()), 'comment', 'bob old app');
select t.eq(public.unread_activity_count(), 2, 'bob new count');
select t.eq(public.unread_notification_count(), 1, 'bob old count');
select t.as_user(:C);
select t.eq((select string_agg(kind || ':' || comment_body, ',') from public.my_activity()), 'reply:deeper', 'cathy');
select t.as_user(:A);
select t.eq((select string_agg(kind, ',') from public.my_activity()), 'comment,comment,comment', 'ann');
-- Someone answering the owner sends them one row, not two.
insert into public.post_comments (id, post_id, user_id, body) values ('30000000-0000-4000-8000-000000000009',:P,:A,'mine');
select t.as_user(:B);
insert into public.post_comments (post_id, user_id, body, parent_id) values (:P,:B,'to ann','30000000-0000-4000-8000-000000000009');
select t.as_user(:A);
select t.eq((select count(*) from public.my_activity() where comment_body='to ann'), 1::bigint, 'one row for ann');
select t.eq((select kind from public.my_activity() where comment_body='to ann'), 'reply', 'and it is a reply');

-- A block stops replies and likes both ways.
select t.as_user(:B);
select public.block_user(:D);
select t.as_user(:D);
select t.refused(format('insert into public.post_comments (post_id,user_id,body,parent_id) values (%L,%L,%L,%L)', :P, :D, 'x', :C1), 'isn''t there');
select t.refused(format('insert into public.post_comment_likes (comment_id,user_id) values (%L,%L)', :C1, :D), 'row-level security');

-- Someone who stopped following hears nothing about a hike they can't open.
reset role;
delete from public.notifications;
delete from public.follows where follower_id=:C and followee_id=:A;
select t.as_user(:A);
insert into public.post_comments (post_id, user_id, body, parent_id) values (:P,:A,'hi cathy',:C2);
insert into public.post_comment_likes (comment_id,user_id) values (:C2,:A);
reset role;
select t.eq((select count(*) from public.notifications where user_id=:C), 0::bigint, 'cathy hears nothing');

-- Deleting a comment takes the thread and its likes.
select t.as_user(:B);
delete from public.post_comments where id=:C1;
reset role;
select t.eq((select count(*) from public.post_comments where id in (:C1,:C2,:C3)), 0::bigint, 'thread gone');
select t.eq((select count(*) from public.post_comment_likes), 0::bigint, 'likes gone');

-- Switchback posts.
insert into public.daily_results (user_id, game, puzzle_date, guesses, seconds) values (:A,'trailwords',current_date,1,100);
select t.as_user(:B);
insert into public.daily_result_comments (owner_id,game,puzzle_date,user_id,body) values (:A,'trailwords',current_date,:B,'fast');
select quote_literal(id) as "G" from public.daily_result_comments where body='fast' \gset
select t.as_user(:A);
insert into public.daily_result_comments (owner_id,game,puzzle_date,user_id,body,parent_id) values (:A,'trailwords',current_date,:A,'thanks',:G);
insert into public.daily_result_comment_likes (comment_id,user_id) values (:G,:A);
select t.refused(format('insert into public.daily_result_comments (owner_id,game,puzzle_date,user_id,body,reply_to_user) values (%L,%L,current_date,%L,%L,%L)', :A, 'trailwords', :A, 'x', :B), 'permission denied');
select t.eq((select count(*) from public.game_post_comments(:A,'trailwords',current_date) where parent_id=:G), 1::bigint, 'game reply');
select t.eq((select like_count from public.game_post_comments(:A,'trailwords',current_date) where id=:G), 1, 'game like');
select t.as_user(:E);
select t.eq((select count(*) from public.game_post_comments(:A,'trailwords',current_date)), 0::bigint, 'eve sees no game comments');
select t.refused(format('insert into public.daily_result_comment_likes (comment_id,user_id) values (%L,%L)', :G, :E), 'row-level security');
-- Signed out: nothing.
select t.as_user(null);
select t.refused(format('select * from public.post_comment_list(%L)', :P), 'permission denied');
select t.refused('select * from public.post_comment_likes', 'permission denied');
select t.refused('select * from public.my_activity()', 'permission denied');
reset role;
-- PostgREST reads a table whose primary key is two foreign keys as a path between their tables.
select t.eq((select count(*) from pg_constraint where contype='f' and confrelid='public.profiles'::regclass
  and conrelid in ('public.post_comment_likes'::regclass,'public.daily_result_comment_likes'::regclass)), 0::bigint, 'no second path to profiles');
-- The installed app asks for post_comments with author:profiles(...), which breaks if there are two links.
select t.eq((select count(*) from pg_constraint where contype='f' and confrelid='public.profiles'::regclass
  and conrelid = 'public.post_comments'::regclass), 1::bigint, 'one link from comments to profiles');
