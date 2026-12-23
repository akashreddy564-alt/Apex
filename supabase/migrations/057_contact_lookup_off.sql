-- 057: switch contact matching off until hikers can opt out of being found
-- by email or phone. No signed-in hiker can call match_contacts; the app's
-- "Find contacts" row then says it couldn't check. Existing matches stay
-- (there are none yet) and still rank in discover_people.
--
-- To switch it back on:
--   grant execute on function public.match_contacts(text[], boolean) to authenticated;

revoke execute on function public.match_contacts(text[], boolean) from public, anon, authenticated;
