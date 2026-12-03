-- Run once on the server, after schema.sql (3. 12. 2026, Jan: "Naredi tako, da smo vsi zdaj med sabo kolegi, ki smo gor").
-- 1. Everyone already on the app who is connected by friendship joins the circle: friends with everyone else in it.
--    It starts from the oldest member who has a friend and takes in their friends, then the friends' friends, and so on;
--    someone who only typed a name (no friend) stays out and joins later through an invite.
-- 2. The switch auto_friends turns on: whoever becomes friends with a member of the circle from now on (an invite link or
--    a code) joins it too (see bm_add). Typing only a name on the bare address joins nothing.
-- Only adds friendships and marks; no reading data is touched. Way back: update bm_settings set v = 'false' where
-- k = 'auto_friends';  stops it for newcomers; friendships made stay, and anyone can remove a friend in the app. The whole
-- state from before is in the dump taken just before this run (rule B-001).
begin;
update bm_settings set v = 'true' where k = 'auto_friends';
do $$ declare seed text; r record; n int; begin
  select m.id into seed from bm_members m where exists (select 1 from bm_friends f where f.a = m.id) order by m.created_at limit 1;
  if seed is null then return; end if;
  perform bm__join(seed);
  loop
    n := 0;
    for r in select m.id from bm_members m where not m.joined_all
        and exists (select 1 from bm_friends f join bm_members c on c.id = f.b where f.a = m.id and c.joined_all)
        order by m.created_at loop
      perform bm__join(r.id); n := n + 1;
    end loop;
    exit when n = 0;
  end loop;
end $$;
commit;
select (select count(*) from bm_members) as members, (select count(*) from bm_friends) as friend_rows,
       (select count(*) from bm_members where joined_all) as in_circle, (select v from bm_settings where k = 'auto_friends') as auto_friends;
