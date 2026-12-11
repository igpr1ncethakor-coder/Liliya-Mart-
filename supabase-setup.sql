-- LILIYA MART: Run this in Supabase SQL Editor after the six tables already exist.
-- It enables customer-owned records and admin-only management.

create or replace function public.is_liliya_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce((select is_admin from public.profiles where id = auth.uid()), false); $$;
revoke all on function public.is_liliya_admin() from public;
grant execute on function public.is_liliya_admin() to anon, authenticated;

-- Create a profile automatically whenever a new Supabase Auth user registers.
create or replace function public.handle_liliya_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, is_admin, full_name, phone)
  values (new.id, new.email, false, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone')
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;
drop trigger if exists on_liliya_auth_user_created on auth.users;
create trigger on_liliya_auth_user_created after insert on auth.users
for each row execute procedure public.handle_liliya_new_user();

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Profiles: users can read/update their own non-admin profile; admins can read all.
drop policy if exists "liliya_profiles_select" on public.profiles;
create policy "liliya_profiles_select" on public.profiles for select to authenticated
using (id = auth.uid() or public.is_liliya_admin());
drop policy if exists "liliya_profiles_update_self" on public.profiles;
create policy "liliya_profiles_update_self" on public.profiles for update to authenticated
using (id = auth.uid() or public.is_liliya_admin())
with check ((id = auth.uid() and is_admin = false) or public.is_liliya_admin());

-- Store catalogue is public read-only. Admins can manage it.
drop policy if exists "liliya_categories_public_read" on public.categories;
create policy "liliya_categories_public_read" on public.categories for select to anon, authenticated
using (is_active = true or public.is_liliya_admin());
drop policy if exists "liliya_categories_admin_all" on public.categories;
create policy "liliya_categories_admin_all" on public.categories for all to authenticated
using (public.is_liliya_admin()) with check (public.is_liliya_admin());
drop policy if exists "liliya_products_public_read" on public.products;
create policy "liliya_products_public_read" on public.products for select to anon, authenticated
using ((active = true and is_available = true) or public.is_liliya_admin());
drop policy if exists "liliya_products_admin_all" on public.products;
create policy "liliya_products_admin_all" on public.products for all to authenticated
using (public.is_liliya_admin()) with check (public.is_liliya_admin());

-- Customers may read and manage only their own addresses.
drop policy if exists "liliya_addresses_own" on public.addresses;
create policy "liliya_addresses_own" on public.addresses for all to authenticated
using (user_id = auth.uid() or public.is_liliya_admin())
with check (user_id = auth.uid() or public.is_liliya_admin());

-- Customers can read their own orders; admin can read/update all orders.
drop policy if exists "liliya_orders_read_own" on public.orders;
create policy "liliya_orders_read_own" on public.orders for select to authenticated
using (user_id = auth.uid() or public.is_liliya_admin());
drop policy if exists "liliya_orders_admin_update" on public.orders;
create policy "liliya_orders_admin_update" on public.orders for update to authenticated
using (public.is_liliya_admin()) with check (public.is_liliya_admin());

-- Order items are visible only when their parent order belongs to the user, or admin.
drop policy if exists "liliya_order_items_read_own" on public.order_items;
create policy "liliya_order_items_read_own" on public.order_items for select to authenticated
using (exists (select 1 from public.orders o where o.id = order_items.order_id and (o.user_id = auth.uid() or public.is_liliya_admin())));

-- Initial admin: after creating your account on the website, replace the email below and run this line.
-- update public.profiles set is_admin = true where email = 'YOUR_LOGIN_EMAIL';


-- Atomic payment confirmation + inventory deduction. Called only by the Netlify
-- server function after the Razorpay signature has been verified.
create or replace function public.confirm_liliya_paid_order(p_order_id uuid, p_payment_id text)
returns boolean language plpgsql security definer set search_path = public
as $$
declare
  v_order_status text;
  r record;
  v_stock integer;
  v_remaining integer;
begin
  select status into v_order_status from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order_status = 'confirmed' then return true; end if;
  if v_order_status = 'paid_stock_review' then return false; end if;

  -- Validate every line before changing any stock, so the transaction is all-or-nothing.
  for r in
    select oi.product_id, oi.quantity, p.stock_quantity, p.stock, p.is_available
    from public.order_items oi join public.products p on p.id = oi.product_id
    where oi.order_id = p_order_id
    order by oi.product_id
    for update of p
  loop
    v_stock := coalesce(r.stock_quantity, r.stock, 0);
    if r.is_available = false or v_stock < r.quantity then
      update public.orders set status = 'paid_stock_review', razorpay_payment_id = p_payment_id where id = p_order_id;
      return false;
    end if;
  end loop;

  for r in
    select oi.product_id, oi.quantity, p.stock_quantity, p.stock
    from public.order_items oi join public.products p on p.id = oi.product_id
    where oi.order_id = p_order_id
    order by oi.product_id
    for update of p
  loop
    v_stock := coalesce(r.stock_quantity, r.stock, 0);
    v_remaining := v_stock - r.quantity;
    update public.products
      set stock = v_remaining, stock_quantity = v_remaining, is_available = (v_remaining > 0)
      where id = r.product_id;
  end loop;

  update public.orders set status = 'confirmed', razorpay_payment_id = p_payment_id where id = p_order_id;
  return true;
end;
$$;
revoke all on function public.confirm_liliya_paid_order(uuid, text) from public, anon, authenticated;
grant execute on function public.confirm_liliya_paid_order(uuid, text) to service_role;
