-- LILIYA MART: restore the store categories.
-- Safe to run more than once. This does not delete or overwrite existing rows.
-- Products are intentionally not seeded with demo prices. Add your real products
-- and verified prices from the Admin dashboard.

insert into public.categories (id, name, name_gu, icon, theme_color, is_active, created_at)
select gen_random_uuid(), v.name, v.name_gu, v.icon, v.theme_color, true, now()
from (values
  ('Vegetables', 'શાકભાજી', '🥦', '#258348'),
  ('Grocery', 'કરિયાણું', '🌾', '#d6a514'),
  ('Medicine', 'દવા', '💊', '#e879a7'),
  ('Fruits', 'ફળો', '🍎', '#3987d7'),
  ('Dairy', 'ડેરી', '🥛', '#8965c7'),
  ('Household', 'ઘરવખરી', '🧹', '#7b8794')
) as v(name, name_gu, icon, theme_color)
where not exists (
  select 1 from public.categories c where lower(c.name) = lower(v.name)
);

-- ADMIN SETUP:
-- 1) Create your account using Sign in > Create a new account on Liliya Mart.
-- 2) Replace YOUR_LOGIN_EMAIL below with the exact email you registered.
-- 3) Run the UPDATE statement separately to grant admin access to your own account.
-- update public.profiles set is_admin = true where lower(email) = lower('YOUR_LOGIN_EMAIL');

-- After admin access is enabled, sign in again and use Admin > Products > Add product.
-- Enter real local prices and stock before accepting customer orders.
