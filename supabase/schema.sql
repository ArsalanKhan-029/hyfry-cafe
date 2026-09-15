-- ============================================================================
-- HYFRY Cafe — full database schema (Supabase / Postgres)
-- ----------------------------------------------------------------------------
-- Run this whole file in the Supabase SQL editor on a FRESH project to
-- recreate the exact database this app expects:
--   tables · RLS policies · storage bucket + policies · all RPC functions
--   seed data (shop config, admin credentials, starter menu)
--
-- Safe to re-run: every statement is idempotent (if not exists / or replace).
--
-- NOTE ON CREDENTIALS: admin credentials live in admin_credentials (seeded
-- below with username Hyfry_Attapur_1). Change the password there after the
-- first login if you wish — admin_login() reads from that table.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.menu_items (
  id text primary key,
  name text not null,
  description text not null,
  price integer not null check (price >= 0),
  rating numeric not null default 4.5 check (rating >= 0 and rating <= 5),
  category text not null,
  image text not null,
  badge text,
  veg boolean not null default true,
  available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  price_delivery integer not null default 0,
  image_url text,
  discount_pickup_dinein integer not null default 0,
  discount_delivery integer not null default 0,
  discount_enabled boolean not null default false
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  phone text not null,
  address text not null,
  items jsonb not null,
  total_amount integer not null check (total_amount >= 0),
  status text not null default 'pending' check (status = any (array[
    'pending','confirmed','preparing','out_for_delivery','delivered','cancelled'
  ])),
  created_at timestamptz not null default now(),
  order_mode text not null default 'delivery',
  customer_phone text,
  device_id text,
  status_updated_at timestamptz not null default now(),
  customer_lat double precision,
  customer_lng double precision,
  distance_km double precision,
  delivery_fee integer not null default 0,
  delivery_minutes integer,
  maps_url text,
  cancelled_at timestamptz
);

create table if not exists public.admin_sessions (
  token uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days')
);

create table if not exists public.device_links (
  device_id text primary key,
  phone text not null,
  linked_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days')
);

create table if not exists public.shop_config (
  id integer primary key check (id = 1),
  lat double precision not null,
  lng double precision not null,
  address_text text not null,
  maps_url text not null,
  updated_at timestamptz not null default now(),
  is_open boolean not null default true,
  delivery_radius_km double precision not null default 6,
  closed_message text not null default 'The cafe is currently closed. Please come back soon!',
  hero_image_url text
);

create table if not exists public.admin_credentials (
  id integer primary key check (id = 1),
  username text not null,
  password text not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Row Level Security
--    SECURITY DEFINER RPCs do all the writes; the anon key only gets the
--    narrow read access listed here.
-- ---------------------------------------------------------------------------

alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.admin_sessions enable row level security;
alter table public.device_links enable row level security;
alter table public.shop_config enable row level security;
alter table public.admin_credentials enable row level security;

drop policy if exists menu_items_public_read on public.menu_items;
create policy menu_items_public_read on public.menu_items
  for select to anon, authenticated
  using (available = true);

drop policy if exists shop_config_public_read on public.shop_config;
create policy shop_config_public_read on public.shop_config
  for select to anon, authenticated
  using (true);

-- orders, admin_sessions, device_links, admin_credentials: no direct anon
-- access at all — everything flows through the SECURITY DEFINER functions.

-- ---------------------------------------------------------------------------
-- 3. Storage bucket for menu images
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('menu-images', 'menu-images', true)
on conflict (id) do nothing;

drop policy if exists public_read_menu_images on storage.objects;
create policy public_read_menu_images on storage.objects
  for select to public
  using (bucket_id = 'menu-images');

-- Uploads are authorized by the app's admin session token passed in the
-- x-admin-token header (the browser sends it, the policy validates it via
-- the is_admin() helper).
drop policy if exists admin_write_menu_images on storage.objects;
create policy admin_write_menu_images on storage.objects
  for insert to public
  with check (
    bucket_id = 'menu-images'
    and is_admin(((current_setting('request.headers', true)::json
      ->> 'x-admin-token'))::uuid)
  );

-- ---------------------------------------------------------------------------
-- 4. Functions
--    (order matters for the SQL-language helpers: is_admin first)
-- ---------------------------------------------------------------------------

-- 4.0 is_admin — session helper used by every admin RPC and storage policy
create or replace function public.is_admin(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $fn$
begin
  return exists (
    select 1 from public.admin_sessions
    where admin_sessions.token = is_admin.p_token
      and admin_sessions.expires_at > now()
  );
end;
$fn$;

-- 4.1 admin_login — credential check against admin_credentials (id = 1)
create or replace function public.admin_login(p_username text, p_password text)
returns uuid
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_token uuid;
  v_username text;
  v_password text;
begin
  select username, password into v_username, v_password
    from public.admin_credentials where id = 1;
  if v_username is null then
    return null;
  end if;
  if p_username is distinct from v_username
     or p_password is distinct from v_password then
    return null;
  end if;
  insert into public.admin_sessions default values returning token into v_token;
  return v_token;
end;
$fn$;

-- 4.2 admin_logout
create or replace function public.admin_logout(p_token uuid)
returns void
language sql
security definer
set search_path = public
as $fn$
  delete from public.admin_sessions where token = admin_logout.p_token;
$fn$;

-- 4.3 admin orders / history
create or replace function public.admin_get_orders(p_token uuid)
returns setof orders
language sql
security definer
set search_path = public
as $fn$
  select public.cleanup_old_data();
  select * from public.orders
  where public.is_admin(admin_get_orders.p_token)
    and status in ('pending','confirmed','preparing','out_for_delivery','ready')
  order by case status when 'pending' then 0 else 1 end, created_at desc;
$fn$;

create or replace function public.admin_get_history(p_token uuid)
returns setof orders
language sql
security definer
set search_path = public
as $fn$
  select public.cleanup_old_data();
  select * from public.orders
  where public.is_admin(admin_get_history.p_token)
    and (
      status in ('delivered')
      or (status = 'cancelled' and cancelled_at > now() - interval '7 days')
    )
  order by coalesce(cancelled_at, status_updated_at, created_at) desc
  limit 200;
$fn$;

create or replace function public.admin_accept_order(p_token uuid, p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if not public.is_admin(p_token) then
    raise exception 'Unauthorized';
  end if;
  update public.orders set status = 'confirmed', status_updated_at = now()
  where id = p_order_id and status = 'pending';
end;
$fn$;

create or replace function public.admin_decline_order(p_token uuid, p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if not public.is_admin(p_token) then
    raise exception 'Unauthorized';
  end if;
  update public.orders set status = 'cancelled', cancelled_at = now(), status_updated_at = now()
  where id = p_order_id and status = 'pending';
end;
$fn$;

create or replace function public.admin_advance_status(p_token uuid, p_order_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_current text;
  v_next text;
begin
  if not public.is_admin(p_token) then
    raise exception 'Unauthorized';
  end if;
  select status into v_current from public.orders where id = p_order_id;
  if v_current = 'confirmed' then v_next := 'preparing';
  elsif v_current = 'preparing' then v_next := 'out_for_delivery';
  elsif v_current = 'out_for_delivery' then v_next := 'delivered';
  else v_next := v_current;
  end if;
  update public.orders set status = v_next, status_updated_at = now()
  where id = p_order_id;
  return v_next;
end;
$fn$;

-- 4.4 manual history deletion (single order or whole history)
create or replace function public.admin_delete_history(p_token uuid, p_order_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_deleted integer;
begin
  if not public.is_admin(p_token) then
    raise exception 'Unauthorized';
  end if;
  if p_order_id is not null then
    delete from public.orders
    where id = p_order_id and status in ('delivered','cancelled');
    get diagnostics v_deleted = row_count;
  else
    delete from public.orders where status in ('delivered','cancelled');
    get diagnostics v_deleted = row_count;
  end if;
  return v_deleted;
end;
$fn$;

-- 4.5 menu item management (discount-aware)
create or replace function public.admin_update_item(
  p_token uuid,
  p_id text,
  p_name text default null,
  p_description text default null,
  p_price integer default null,
  p_price_delivery integer default null,
  p_image_url text default null,
  p_badge text default null,
  p_veg boolean default null,
  p_available boolean default null,
  p_discount_pickup_dinein integer default null,
  p_discount_delivery integer default null,
  p_discount_enabled boolean default null
)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if not public.is_admin(p_token) then
    raise exception 'Unauthorized';
  end if;
  update public.menu_items set
    name = coalesce(p_name, name),
    description = coalesce(p_description, description),
    price = coalesce(p_price, price),
    price_delivery = coalesce(p_price_delivery, price_delivery),
    image_url = coalesce(p_image_url, image_url),
    image = coalesce(p_image_url, image),
    badge = coalesce(p_badge, badge),
    veg = coalesce(p_veg, veg),
    available = coalesce(p_available, available),
    discount_pickup_dinein = coalesce(p_discount_pickup_dinein, discount_pickup_dinein),
    discount_delivery = coalesce(p_discount_delivery, discount_delivery),
    discount_enabled = coalesce(p_discount_enabled, discount_enabled)
  where id = p_id;
end;
$fn$;

create or replace function public.admin_add_item(
  p_token uuid,
  p_id text,
  p_name text,
  p_description text,
  p_price integer,
  p_price_delivery integer,
  p_image_url text,
  p_category text,
  p_badge text default null,
  p_veg boolean default true,
  p_discount_pickup_dinein integer default null,
  p_discount_delivery integer default null,
  p_discount_enabled boolean default null
)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if not public.is_admin(p_token) then
    raise exception 'Unauthorized';
  end if;
  insert into public.menu_items
    (id, name, description, price, price_delivery, category, image, image_url, badge, veg,
     discount_pickup_dinein, discount_delivery, discount_enabled)
  values
    (p_id, p_name, p_description, p_price, p_price_delivery, p_category, p_image_url, p_image_url, p_badge, p_veg,
     coalesce(p_discount_pickup_dinein, 0), coalesce(p_discount_delivery, 0), coalesce(p_discount_enabled, false));
end;
$fn$;

create or replace function public.admin_delete_item(p_token uuid, p_id text)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if not public.is_admin(p_token) then
    raise exception 'Unauthorized';
  end if;
  delete from public.menu_items where id = p_id;
end;
$fn$;

-- 4.6 shop settings
create or replace function public.admin_get_settings(p_token uuid)
returns jsonb
language sql
security definer
set search_path = public
as $fn$
  select jsonb_build_object(
    'is_open', sc.is_open,
    'delivery_radius_km', sc.delivery_radius_km,
    'closed_message', sc.closed_message,
    'hero_image_url', sc.hero_image_url
  )
  from public.shop_config sc
  where public.is_admin(p_token) and sc.id = 1;
$fn$;

create or replace function public.admin_update_settings(
  p_token uuid,
  p_is_open boolean default null,
  p_radius_km double precision default null,
  p_closed_message text default null,
  p_hero_image_url text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if not public.is_admin(p_token) then
    raise exception 'Unauthorized';
  end if;
  update public.shop_config set
    is_open = coalesce(p_is_open, is_open),
    delivery_radius_km = coalesce(p_radius_km, delivery_radius_km),
    closed_message = coalesce(p_closed_message, closed_message),
    hero_image_url = coalesce(p_hero_image_url, hero_image_url),
    updated_at = now()
  where id = 1;
end;
$fn$;

create or replace function public.get_public_settings()
returns jsonb
language sql
security definer
set search_path = public
as $fn$
  select jsonb_build_object(
    'is_open', sc.is_open,
    'delivery_radius_km', sc.delivery_radius_km,
    'closed_message', sc.closed_message,
    'hero_image_url', sc.hero_image_url
  )
  from public.shop_config sc where sc.id = 1;
$fn$;

-- 4.7 customer order history (24-hour retention)
create or replace function public.get_orders_by_phone(p_phone text, p_device_id text default null)
returns setof orders
language sql
security definer
set search_path = public
as $fn$
  select public.cleanup_old_data();
  select * from public.orders
  where phone = btrim(p_phone)
    and created_at > now() - interval '24 hours'
  order by created_at desc
  limit 20;
$fn$;

create or replace function public.link_device(p_phone text, p_device_id text)
returns void
language sql
security definer
set search_path = public
as $fn$
  insert into public.device_links (device_id, phone) values (link_device.p_device_id, link_device.p_phone)
  on conflict (device_id) do update set phone = excluded.phone, linked_at = now(), expires_at = now() + interval '7 days';
$fn$;

-- 4.8 retention sweep — runs opportunistically before list queries.
-- Delivered/cancelled orders are kept for 24 hours, then purged.
create or replace function public.cleanup_old_data()
returns void
language sql
security definer
set search_path = public
as $fn$
  delete from public.orders
  where (
    (status in ('delivered') and status_updated_at < now() - interval '24 hours')
    or
    (status = 'cancelled' and cancelled_at is not null and cancelled_at < now() - interval '24 hours')
  );
  delete from public.device_links where expires_at < now();
  delete from public.admin_sessions where expires_at < now();
$fn$;

-- 4.9 place_order — the server-side order engine.
-- Enforces: shop open, mandatory location, per-mode discounts, delivery
-- radius limit, distance-based delivery fee, and writes the order.
create or replace function public.place_order(
  p_customer_name text,
  p_phone text,
  p_address text,
  p_items jsonb,
  p_mode text default 'delivery',
  p_lat double precision default null,
  p_lng double precision default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_id uuid;
  v_subtotal integer := 0;
  v_fee integer := 0;
  v_minutes integer;
  v_dist double precision;
  v_qty integer;
  v_row public.menu_items%rowtype;
  v_elem jsonb;
  v_lines jsonb := '[]'::jsonb;
  v_shop record;
  v_unit integer;
  v_pct integer;
begin
  if p_customer_name is null or btrim(p_customer_name) = '' then
    raise exception 'Name is required';
  end if;
  if p_phone is null or btrim(p_phone) !~ '^[0-9+\-\s]{8,15}$' then
    raise exception 'Valid phone is required';
  end if;
  if p_mode not in ('delivery','pickup','dinein') then
    raise exception 'Invalid order mode';
  end if;

  select * into v_shop from public.shop_config where id = 1;
  if v_shop is null then
    raise exception 'Shop is not configured';
  end if;
  if v_shop.is_open is not true then
    raise exception 'STORE_CLOSED: %', coalesce(v_shop.closed_message, 'The cafe is currently closed.');
  end if;

  if p_lat is null or p_lng is null then
    raise exception 'Location access is mandatory to place an order';
  end if;

  if p_mode = 'delivery' and (p_address is null or length(btrim(p_address)) < 10) then
    raise exception 'Full address with apartment & landmark is required';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty';
  end if;

  for v_elem in select jsonb_array_elements(p_items) loop
    select * into v_row from public.menu_items
      where id = v_elem->>'id' and available = true;
    if not found then
      raise exception 'Unknown or unavailable item: %', v_elem->>'id';
    end if;
    v_qty := greatest(least(coalesce((v_elem->>'qty')::int, 1), 50), 1);

    if p_mode = 'delivery' then
      v_unit := coalesce(v_row.price_delivery, v_row.price);
      v_pct := case when v_row.discount_enabled then coalesce(v_row.discount_delivery, 0) else 0 end;
    else
      v_unit := v_row.price;
      v_pct := case when v_row.discount_enabled then coalesce(v_row.discount_pickup_dinein, 0) else 0 end;
    end if;
    v_pct := least(greatest(v_pct, 0), 90);
    v_unit := greatest(round(v_unit * (100 - v_pct) / 100.0)::int, 0);

    v_subtotal := v_subtotal + v_unit * v_qty;
    v_lines := v_lines || jsonb_build_object(
      'id', v_row.id,
      'name', v_row.name,
      'price', v_unit,
      'qty', v_qty,
      'discount_pct', v_pct
    );
  end loop;

  -- geodesic distance from the shop (haversine)
  v_dist := 6371 * 2 * asin(sqrt(
    power(sin(radians(p_lat - v_shop.lat) / 2), 2) +
    cos(radians(v_shop.lat)) * cos(radians(p_lat)) *
    power(sin(radians(p_lng - v_shop.lng) / 2), 2)
  ));

  if p_mode = 'delivery' then
    if v_dist > coalesce(v_shop.delivery_radius_km, 6) then
      raise exception 'OUT_OF_RADIUS: You are about % km away — beyond our % km delivery radius.',
        round(v_dist::numeric, 1), round(coalesce(v_shop.delivery_radius_km, 6)::numeric, 0);
    end if;

    if v_dist <= 2 then
      v_fee := 0;
      v_minutes := 30;
    elsif v_dist <= 3 then
      v_fee := 49;
      v_minutes := 45;
      if v_subtotal >= 300 then
        v_fee := 0;
      end if;
    else
      v_fee := 49 + (ceil(v_dist) - 3)::int * 25;
      v_minutes := 45 + (ceil(v_dist) - 3)::int * 15;
      if v_subtotal >= 300 + ((ceil(v_dist) - 3) * 100) then
        v_fee := 0;
      end if;
    end if;
  else
    v_fee := 0;
    v_minutes := 20;
  end if;

  insert into public.orders (
    customer_name, phone, customer_phone, address, order_mode,
    items, total_amount, device_id,
    customer_lat, customer_lng, distance_km, delivery_fee, delivery_minutes, maps_url
  )
  values (
    btrim(p_customer_name), btrim(p_phone), btrim(p_phone),
    case when p_mode = 'delivery' then btrim(p_address) else '' end,
    p_mode, v_lines, v_subtotal + v_fee,
    left(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-device-id', ''), 64),
    p_lat, p_lng,
    case when p_mode = 'delivery' then round(v_dist::numeric, 2) else null end,
    v_fee, v_minutes,
    case when p_mode = 'delivery'
      then 'https://www.google.com/maps/dir/?api=1&destination=' || p_lat::text || ',' || p_lng::text
      else null end
  )
  returning id into v_id;

  return v_id;
end;
$fn$;

-- ---------------------------------------------------------------------------
-- 5. Seed data
-- ---------------------------------------------------------------------------

insert into public.shop_config (id, lat, lng, address_text, maps_url)
values (
  1,
  17.35768,
  78.4200013,
  'ZN Enclave, Plot 25, Naidu Colony, Upperpally, Hyderabad, Telangana 500048',
  'https://maps.app.goo.gl/Yv2gt6fUkw8KSJsy8'
)
on conflict (id) do nothing;

insert into public.admin_credentials (id, username, password)
values (1, 'Hyfry_Attapur_1', 'hyfry_p@$$w0rd')
on conflict (id) do nothing;

insert into public.menu_items
  (id, name, description, price, price_delivery, rating, category, image, badge, veg, sort_order)
values
  ('crispy-chicken-burger', 'Crispy Chicken Burger', 'Golden fried chicken, crisp lettuce & house mayo in a toasted brioche bun.', 189, 189, 4.8, 'Burgers', '/menu/crispy-chicken-burger.png', 'Chef’s Pick', false, 1),
  ('paneer-wrap', 'Paneer Tikka Wrap', 'Smoky tandoori paneer, onions & mint chutney rolled in a soft paratha.', 159, 159, 4.7, 'Wraps & Rolls', '/menu/paneer-wrap.png', 'Bestseller', true, 2),
  ('steamed-momos', 'Steamed Veg Momos', 'Hand-folded dumplings stuffed with veggies, served with fiery red chutney.', 119, 119, 4.9, 'Momos', '/menu/steamed-momos.png', 'Most Loved', true, 3),
  ('peri-peri-fries', 'Peri Peri Loaded Fries', 'Crispy fries tossed in tangy peri peri spice with a creamy dip.', 129, 129, 4.6, 'Sides', '/menu/peri-peri-fries.png', null, true, 4),
  ('tandoori-pizza', 'Tandoori Paneer Pizza', 'Personal pan pizza loaded with tandoori paneer & molten cheese.', 219, 219, 4.5, 'Pizzas', '/menu/tandoori-pizza.png', null, true, 5),
  ('grilled-sandwich', 'Grilled Club Sandwich', 'Triple-layer grilled sandwich with cheese, veggies & herbed butter.', 139, 139, 4.4, 'Sides', '/menu/grilled-sandwich.png', null, true, 6),
  ('cold-coffee', 'Classic Cold Coffee', 'Thick, frothy cold coffee topped with cream & chocolate drizzle.', 99, 99, 4.7, 'Beverages', '/menu/cold-coffee.png', null, true, 7),
  ('loaded-nachos', 'Cheesy Loaded Nachos', 'Corn nachos smothered in cheese, salsa & jalapeños.', 149, 149, 4.5, 'Sides', '/menu/loaded-nachos.png', null, true, 8)
on conflict (id) do nothing;
