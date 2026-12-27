-- 071: blocks stay private. ann owns the hike; bob, cat and dan follow her. bob and dan block each other.
\set A '''00000000-0000-4000-8000-000000000001'''
\set B '''00000000-0000-4000-8000-000000000002'''
\set C '''00000000-0000-4000-8000-000000000003'''
\set D '''00000000-0000-4000-8000-000000000004'''
\set P '''20000000-0000-4000-8000-000000000001'''
\set C1 '''30000000-0000-4000-8000-000000000001'''
\set C2 '''30000000-0000-4000-8000-000000000002'''
create function t.err(q text) returns text language plpgsql as $$
begin execute q; return 'no error'; exception when others then return sqlerrm; end $$;
select t.person(1,'annie'), t.person(2,'bobby'), t.person(3,'cathy'), t.person(4,'danny');
insert into public.follows (follower_id, followee_id) values (:B,:A),(:C,:A),(:D,:A);
insert into public.trails (id, name, region, distance_km, elevation_gain_m, source, path, trailhead) values
  ('10000000-0000-4000-8000-000000000001','Test Peak','Somewhere, GA',5,300,'catalog','SRID=4326;LINESTRING(-83.9 34.7, -83.9 34.745)','SRID=4326;POINT(-83.9 34.7)');
insert into public.hike_logs (id, user_id, trail_id, duration_seconds) values (:P,:A,'10000000-0000-4000-8000-000000000001',3600);
insert into public.posts (id, user_id, trail_id, bucket, hiked_at) values (:P,:A,'10000000-0000-4000-8000-000000000001','loved',now()) on conflict do nothing;
insert into public.daily_results (user_id, game, puzzle_date, guesses, seconds) values (:A,'trailwords',current_date,1,100);

select t.as_user(:B);
insert into public.post_comments (id, post_id, user_id, body) values (:C1,:P,:B,'top');
insert into public.post_likes (post_id,user_id) values (:P,:B);
insert into public.daily_result_likes (owner_id,game,puzzle_date,user_id) values (:A,'trailwords',current_date,:B);
insert into public.daily_result_comments (owner_id,game,puzzle_date,user_id,body) values (:A,'trailwords',current_date,:B,'fast');
select quote_literal(id) as "G" from public.daily_result_comments where body='fast' \gset
select t.as_user(:C);
insert into public.post_comments (id, post_id, user_id, body, parent_id) values (:C2,:P,:C,'to bob',:C1);
insert into public.post_comments (id, post_id, user_id, body) values ('30000000-0000-4000-8000-000000000003',:P,:C,'cat top');
insert into public.daily_result_comments (owner_id,game,puzzle_date,user_id,body,parent_id) values (:A,'trailwords',current_date,:C,'to bob',:G);
insert into public.daily_result_comments (owner_id,game,puzzle_date,user_id,body) values (:A,'trailwords',current_date,:C,'cat top');
select quote_literal(id) as "H" from public.daily_result_comments where body='cat top' \gset
select t.as_user(:B);
insert into public.post_comment_likes (comment_id,user_id) values ('30000000-0000-4000-8000-000000000003',:B);
insert into public.daily_result_comment_likes (comment_id,user_id) values (:H,:B);

-- 1. dan forges cat as the author, answering bob: same words with and without a cat/bob block.
\set forge 'format(''insert into public.post_comments (post_id,user_id,body,parent_id) values (%L,%L,%L,%L)'', :P, :C, ''x'', :C1)'
\set forgeg 'format(''insert into public.daily_result_comments (owner_id,game,puzzle_date,user_id,body,parent_id) values (%L,%L,current_date,%L,%L,%L)'', :A, ''trailwords'', :C, ''x'', :G)'
select t.as_user(:D);
select quote_literal(t.err(:forge)) as "OPEN", quote_literal(t.err(:forgeg)) as "OPENG" \gset
reset role;
insert into public.blocks (blocker_id, blocked_id) values (:B,:C);
select t.as_user(:D);
select t.eq(t.err(:forge), :OPEN::text, 'hike: a block reads the same');
select t.eq(t.err(:forgeg), :OPENG::text, 'switchback: a block reads the same');
select t.ok(:OPEN <> 'no error' and :OPENG <> 'no error', 'forging is refused');
reset role;
delete from public.blocks;

-- Before the block dan sees everything; after it, nothing of bob's.
select t.as_user(:D);
select t.eq((select count(*) from public.post_likes where user_id=:B) + (select count(*) from public.daily_result_likes where user_id=:B)
  + (select count(*) from public.post_comment_likes where user_id=:B) + (select count(*) from public.daily_result_comment_likes where user_id=:B), 4::bigint, 'four likes before');
select t.eq((select count(*) from public.post_comment_list(:P)), 3::bigint, 'three comments before');
select t.eq((select like_count from public.post_comment_list(:P) where body='cat top'), 1, 'counted before');
select public.block_user(:B);
select t.eq((select count(*) from public.post_likes where user_id=:B), 0::bigint, 'post like hidden');
select t.eq((select count(*) from public.daily_result_likes where user_id=:B), 0::bigint, 'game like hidden');
select t.eq((select count(*) from public.post_comment_likes where user_id=:B), 0::bigint, 'comment like hidden');
select t.eq((select count(*) from public.daily_result_comment_likes where user_id=:B), 0::bigint, 'game comment like hidden');
select t.eq((select string_agg(body, ',') from public.post_comment_list(:P)), 'cat top', 'no replies to a hidden comment');
select t.eq((select string_agg(body, ',') from public.game_post_comments(:A,'trailwords',current_date)), 'cat top', 'nor on switchback');
select t.eq((select like_count from public.post_comment_list(:P) where body='cat top'), 0, 'not counted after');
-- bob, the blocked one, loses sight of dan the same way.
insert into public.post_likes (post_id,user_id) values (:P,:D);
select t.as_user(:B);
select t.eq((select count(*) from public.post_likes where user_id=:D), 0::bigint, 'both ways');

-- 3. reply_to_user can't be read, by name or by star.
select t.as_user(:C);
select t.refused('select reply_to_user from public.post_comments', 'permission denied');
select t.refused('select * from public.post_comments', 'permission denied');
select t.refused('select reply_to_user from public.daily_result_comments', 'permission denied');

-- What installed apps send still works: read with the author, comment, like twice, unlike, delete.
select t.eq((select count(*) from (select c.id, c.user_id, c.body, c.created_at, p.username, p.display_name from public.post_comments c
  join public.profiles p on p.id = c.user_id where c.post_id = :P order by c.created_at limit 200) x), 3::bigint, 'old comment list');
insert into public.post_comments (post_id, user_id, body) values (:P,:C,'bye');
insert into public.post_likes (post_id,user_id) values (:P,:C) on conflict (post_id,user_id) do nothing;
insert into public.post_likes (post_id,user_id) values (:P,:C) on conflict (post_id,user_id) do nothing;
select t.eq((select count(*) from public.post_likes where user_id=:C), 1::bigint, 'liked once');
delete from public.post_likes where post_id=:P and user_id=:C;
select t.eq((select count(*) from public.post_likes where user_id=:C), 0::bigint, 'unliked');
delete from public.post_comments where id = (select id from public.post_comments where body='bye');
select t.eq((select count(*) from public.post_comments where body='bye'), 0::bigint, 'deleted');
select t.eq((select count(*) from public.game_posts(null, 20) where comments = 3), 1::bigint, 'game feed still counts');
-- Bells still ring for replies.
select t.as_user(:B);
select t.eq((select count(*) from public.my_activity() where kind='reply'), 1::bigint, 'bob hears the reply');
