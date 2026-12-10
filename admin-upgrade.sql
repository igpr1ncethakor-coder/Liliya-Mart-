-- LILIYA MART ADMIN UPGRADE

-- Ensure the admin-check function exists before creating Storage policies.
-- This function is also defined in supabase-setup.sql. Including it here makes
-- this upgrade safe to run even if that earlier setup script was skipped.
create or replace function public.is_liliya_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $
  select coalesce(
    (select is_admin from public.profiles where id = auth.uid()),
    false
  );
$;

revoke all on function public.is_liliya_admin() from public;
grant execute on function public.is_liliya_admin() to anon, authenticated;

-- Run this complete script once in Supabase Dashboard > SQL Editor.
-- Enables product photo uploads, customer blocking and admin order controls.

alter table public.profiles
  add column if not exists is_banned boolean not null default false;

-- Publicly readable product photos; only admins can upload, replace or delete.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('product-images','product-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Liliya product photos public read" on storage.objects;
create policy "Liliya product photos public read"
on storage.objects for select to public
using (bucket_id = 'product-images');

drop policy if exists "Liliya admins upload product photos" on storage.objects;
create policy "Liliya admins upload product photos"
on storage.objects for insert to authenticated
with check (bucket_id = 'product-images' and public.is_liliya_admin());

drop policy if exists "Liliya admins update product photos" on storage.objects;
create policy "Liliya admins update product photos"
on storage.objects for update to authenticated
using (bucket_id = 'product-images' and public.is_liliya_admin())
with check (bucket_id = 'product-images' and public.is_liliya_admin());

drop policy if exists "Liliya admins delete product photos" on storage.objects;
create policy "Liliya admins delete product photos"
on storage.objects for delete to authenticated
using (bucket_id = 'product-images' and public.is_liliya_admin());

-- Blocked customers cannot insert new orders through the normal customer session.
drop policy if exists "liliya_orders_insert_unbanned" on public.orders;
create policy "liliya_orders_insert_unbanned"
on public.orders for insert to authenticated
with check (
  user_id = auth.uid()
  and (
    public.is_liliya_admin()
    or not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_banned = true
    )
  )
);

-- Admins can update customer profiles to ban/unban; existing admin profile
-- update policy from supabase-setup.sql already grants this.
