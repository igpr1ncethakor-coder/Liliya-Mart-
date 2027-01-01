-- LILIYA MART: Customer product requests. Already applied to the live project.
create table if not exists public.product_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 product_name text not null check(char_length(trim(product_name)) between 2 and 120),
 quantity integer not null default 1 check(quantity between 1 and 99),
 status text not null default 'pending' check(status in ('pending','available','unavailable','accepted','declined')),
 quoted_price numeric(10,2), admin_note text,
 order_id uuid references public.orders(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint product_requests_price_status check((status in ('available','accepted') and quoted_price is not null and quoted_price>0) or status not in ('available','accepted'))
);
create index if not exists product_requests_user_created_idx on public.product_requests(user_id,created_at desc);
create index if not exists product_requests_status_created_idx on public.product_requests(status,created_at desc);
alter table public.product_requests enable row level security;
grant select,insert,update on public.product_requests to authenticated;
drop policy if exists liliya_product_requests_select on public.product_requests;
create policy liliya_product_requests_select on public.product_requests for select to authenticated using(user_id=(select auth.uid()) or public.is_liliya_admin());
drop policy if exists liliya_product_requests_insert on public.product_requests;
create policy liliya_product_requests_insert on public.product_requests for insert to authenticated with check(user_id=(select auth.uid()) and status='pending' and quoted_price is null);
drop policy if exists liliya_product_requests_admin_update on public.product_requests;
create policy liliya_product_requests_admin_update on public.product_requests for update to authenticated using(public.is_liliya_admin()) with check(public.is_liliya_admin());
drop policy if exists liliya_product_requests_customer_response on public.product_requests;
create policy liliya_product_requests_customer_response on public.product_requests for update to authenticated using(user_id=(select auth.uid()) and status='available') with check(user_id=(select auth.uid()) and status in ('accepted','declined'));
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='product_requests') then alter publication supabase_realtime add table public.product_requests; end if;
end $$;

create or replace function public.guard_liliya_product_request_customer_update()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
 if not public.is_liliya_admin() then
  if old.user_id is distinct from (select auth.uid())
   or old.status <> 'available'
   or new.status not in ('accepted','declined')
   or new.user_id is distinct from old.user_id
   or new.product_name is distinct from old.product_name
   or new.quantity is distinct from old.quantity
   or new.quoted_price is distinct from old.quoted_price
   or new.admin_note is distinct from old.admin_note
   or new.order_id is distinct from old.order_id
   or new.created_at is distinct from old.created_at then
   raise exception 'Customers may only accept or decline an available product request';
  end if;
 end if;
 return new;
end;
$$;
drop trigger if exists guard_liliya_product_request_customer_update on public.product_requests;
create trigger guard_liliya_product_request_customer_update before update on public.product_requests
for each row execute function public.guard_liliya_product_request_customer_update();
