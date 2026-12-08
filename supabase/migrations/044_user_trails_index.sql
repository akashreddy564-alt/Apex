-- Users' own trails are 2 of ~70k rows; without this, reading them scanned
-- the whole table and timed out, which stopped the phone's sync.
create index if not exists trails_user_source_idx on public.trails (owner_id) where source = 'user';
analyze public.trails;
