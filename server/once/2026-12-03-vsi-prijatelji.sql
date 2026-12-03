-- Run once on the server, after schema.sql (3. 12. 2026, Jan: "Naredi tako, da smo vsi zdaj med sabo kolegi, ki smo gor").
-- 1. Everyone already on the app joins the circle: friends with everyone else.
-- 2. The switch auto_friends turns on: whoever becomes friends with a member of the circle from now on (an invite link or
--    a code) joins it too (see bm_add). Typing only a name on the bare address joins nothing.
-- Only adds friendships and marks; no reading data is touched. Way back: update bm_settings set v = 'false' where
-- k = 'auto_friends';  stops it for newcomers; friendships made stay, and anyone can remove a friend in the app. The whole
-- state from before is in the dump taken just before this run (rule B-001).
begin;
update bm_settings set v = 'true' where k = 'auto_friends';
do $$ declare r record; begin
  for r in select id from bm_members order by created_at loop perform bm__join(r.id); end loop;
end $$;
commit;
select (select count(*) from bm_members) as members, (select count(*) from bm_friends) as friend_rows,
       (select count(*) from bm_members where joined_all) as in_circle, (select v from bm_settings where k = 'auto_friends') as auto_friends;
