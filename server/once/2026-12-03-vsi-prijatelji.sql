-- Run once on the server, after schema.sql (3. 12. 2026, Jan: "Naredi tako, da smo vsi zdaj med sabo kolegi, ki smo gor").
-- 1. Everyone already on the app becomes friends with everyone else.
-- 2. The switch auto_friends turns on: whoever joins from now on becomes friends with everyone too (see bm_register).
-- Way back: update bm_settings set v = 'false' where k = 'auto_friends';  stops it for new members; friendships made
-- stay, and anyone can remove a friend in the app. The whole state from before is in the dump taken just before this run.
begin;
update bm_settings set v = 'true' where k = 'auto_friends';
select bm__everyone(id) from bm_members order by created_at;
commit;
select (select count(*) from bm_members) as members, (select count(*) from bm_friends) as friend_rows,
       (select v from bm_settings where k = 'auto_friends') as auto_friends;
