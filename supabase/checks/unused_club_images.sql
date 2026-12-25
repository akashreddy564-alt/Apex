-- Club pictures no club uses: a replaced one that didn't get removed, or a
-- club that went with its last member. Read only. Delete them in the
-- dashboard under Storage, club-images.
select o.name, o.created_at
from storage.objects o
where o.bucket_id = 'club-images'
  and o.created_at < now() - interval '1 day'
  and not exists (select 1 from public.clubs c where o.name in (c.logo_path, c.cover_path))
order by o.created_at;
