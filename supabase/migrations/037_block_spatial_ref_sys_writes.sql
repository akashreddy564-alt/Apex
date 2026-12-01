-- supabase/migrations/037_block_spatial_ref_sys_writes.sql
-- (applied to production project sokcfkoogbniifrifyti via apply_migration on 2026-12-01;
--  highest migration on main is 035, #93 adds 036, so this is 037)
--
-- 037: stop public (anon / authenticated) writes to public.spatial_ref_sys.
--
-- public.spatial_ref_sys is PostGIS's SRID reference table. It is owned by
-- supabase_admin, has RLS off and grants INSERT/UPDATE/DELETE/TRUNCATE to anon
-- and authenticated, so anyone holding the public anon key could modify it
-- through the Data API. The postgres role cannot enable RLS or revoke those
-- grants (not the owner, no grant option), so guard it with triggers instead.
-- Reads stay open (reference data; PostGIS may read it). The app never uses
-- this table directly. supabase_admin / postgres / service_role are unaffected.

create or replace function apex_private.block_public_spatial_ref_sys_writes()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception 'spatial_ref_sys is read-only'
      using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists spatial_ref_sys_block_public_row_writes on public.spatial_ref_sys;
create trigger spatial_ref_sys_block_public_row_writes
  before insert or update or delete on public.spatial_ref_sys
  for each row execute function apex_private.block_public_spatial_ref_sys_writes();

drop trigger if exists spatial_ref_sys_block_public_truncate on public.spatial_ref_sys;
create trigger spatial_ref_sys_block_public_truncate
  before truncate on public.spatial_ref_sys
  for each statement execute function apex_private.block_public_spatial_ref_sys_writes();

-- NOT applied (failed in production with 42501 "must be owner of table spatial_ref_sys"):
--   alter table public.spatial_ref_sys enable row level security;
--   create policy spatial_ref_sys_read on public.spatial_ref_sys for select to anon, authenticated using (true);
--   revoke insert, update, delete, truncate, references, trigger on public.spatial_ref_sys from anon, authenticated;
-- Those need the table owner (supabase_admin), i.e. Supabase support.
