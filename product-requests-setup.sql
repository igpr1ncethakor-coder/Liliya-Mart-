-- LILIYA MART: Customer "Request a Product" feature
-- Run once in Supabase Dashboard > SQL Editor.

create table if not exists public.product_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_name text not null check (char_length(trim(product_name)) between 2 and 120),
  quantity integer not null default 1 check (quantity between 1 and 99),
  status text not null default 'pending'
    check (status in ('pending','available','unavailable','accepted','declined')),
  quoted_price numeric(10,2),
  admin_note text,
  order_id uuid references public.orders(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_requests_price_status check (
    (status in ('available','accepted') and quoted_price is not null and quoted_price > 0)
    or status not in ('available','accepted')
  )
);

create index if not exists product_requests_user_created_idx
  on public.product_requests(user_id, created_at desc);
create index if not exists product_requests_status_created_idx
  on public.product_requests(status, created_at desc);

alter table public.product_requests enable row level security;

drop policy if exists "liliya_product_requests_read_own_or_admin" on public.product_requests;
create policy "liliya_product_requests_read_own_or_admin"
on public.product_requests for select to authenticated
using (user_id = auth.uid() or public.is_liliya_admin());

drop policy if exists "liliya_product_requests_insert_own" on public.product_requests;
create policy "liliya_product_requests_insert_own"
on public.product_requests for insert to authenticated
with check (user_id = auth.uid() and status = 'pending' and quoted_price is null);

drop policy if exists "liliya_product_requests_admin_update" on public.product_requests;
create policy "liliya_product_requests_admin_update"
on public.product_requests for update to authenticated
using (public.is_liliya_admin())
with check (public.is_liliya_admin());

create or replace function public.respond_to_liliya_product_request(
  p_request_id uuid,
  p_accept boolean
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in is required';
  end if;

  update public.product_requests
  set status = case when p_accept then 'accepted' else 'declined' end,
      updated_at = now()
  where id = p_request_id
    and user_id = auth.uid()
    and status = 'available'
    and quoted_price is not null;

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

revoke all on function public.respond_to_liliya_product_request(uuid, boolean) from public, anon;
grant execute on function public.respond_to_liliya_product_request(uuid, boolean) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'product_requests'
  ) then
    alter publication supabase_realtime add table public.product_requests;
  end if;
end $$;
