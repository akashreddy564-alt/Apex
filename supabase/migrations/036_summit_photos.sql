-- Summit's landmark photos.
--
-- A public, read-only bucket: one 1080 px JPEG per landmark, credited in the
-- app after each game. Public so the app can fetch and cache a photo
-- without signing in. Nobody writes from the app; scripts/summit/upload.mjs
-- fills it with the service role key, which skips row level security, so
-- no insert or update policy is needed here.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('summit', 'summit', true, 2097152, array['image/jpeg'])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
