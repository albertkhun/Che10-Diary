-- Che10 Studio: products, orders, admin access and product images.
-- Visitors can only read published products and call place_order / get_order.
-- Everything else needs a signed-in user listed in public.admins.

-- Tables ---------------------------------------------------------------------

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  description text not null default '',
  category text not null,
  price integer not null check (price > 0),
  original integer check (original > price),
  stock integer not null default 0 check (stock >= 0),
  image text not null,
  sizes text[] not null default '{}',
  colors text[] not null default '{}',
  status text not null default 'Draft' check (status in ('Published', 'Draft')),
  created_at timestamptz not null default now()
);

create table public.orders (
  id bigint generated always as identity (start with 1001) primary key,
  number text generated always as ('CH-' || id::text) stored unique,
  -- Secret part of the customer's order link.
  token uuid not null unique default gen_random_uuid(),
  -- Sent by the browser so a retried request cannot create a second order.
  request_id uuid not null unique,
  name text not null,
  phone text not null,
  email text not null default '',
  address text not null,
  city text not null,
  state text not null,
  pin text not null,
  subtotal integer not null check (subtotal > 0),
  shipping integer not null check (shipping >= 0),
  total integer not null check (total = subtotal + shipping),
  method text not null default 'Cash on Delivery' check (method in ('Cash on Delivery', 'Online')),
  payment text not null default 'Unpaid' check (payment in ('Paid', 'Unpaid', 'Refunded')),
  status text not null default 'New' check (status in ('New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled')),
  created_at timestamptz not null default now()
);
create index orders_phone_created on public.orders (phone, created_at);
create index orders_created on public.orders (created_at desc);

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  -- Copied at the time of sale so later product edits don't change old orders.
  name text not null,
  price integer not null check (price > 0),
  qty integer not null check (qty > 0),
  size text not null default '',
  color text not null default ''
);
create index order_items_order on public.order_items (order_id);
create index order_items_product on public.order_items (product_id);

-- Access rules ---------------------------------------------------------------

alter table public.admins enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

revoke all on public.admins, public.products, public.orders, public.order_items from anon, authenticated;
grant all on public.admins, public.products, public.orders, public.order_items to service_role;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

grant select on public.products to anon, authenticated;
-- No update on stock here: it only changes through set_stock and orders.
grant insert, delete on public.products to authenticated;
grant update (name, description, category, price, original, image, sizes, colors, status) on public.products to authenticated;
grant select on public.orders, public.order_items to authenticated;

create policy "Anyone reads published products" on public.products
  for select to anon, authenticated using (status = 'Published');
create policy "Admins read all products" on public.products
  for select to authenticated using ((select public.is_admin()));
create policy "Admins add products" on public.products
  for insert to authenticated with check ((select public.is_admin()));
create policy "Admins edit products" on public.products
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins delete products" on public.products
  for delete to authenticated using ((select public.is_admin()));
create policy "Admins read orders" on public.orders
  for select to authenticated using ((select public.is_admin()));
create policy "Admins read order items" on public.order_items
  for select to authenticated using ((select public.is_admin()));

-- Customer functions ---------------------------------------------------------
-- Errors raised with code P0001 are written for customers and shown as they are.

-- Keep in step with shippingFor() in src/context/StoreContext.jsx (display only).
create function public.shipping_for(subtotal integer) returns integer
language sql immutable set search_path = '' as $$
  select case when subtotal >= 1999 then 0 else 99 end;
$$;

-- p_items: [{ "id": uuid, "qty": int, "size": text, "color": text }]
-- p_expected_total is what the customer saw. It is never used as the price;
-- the order is refused if it no longer matches the real total.
create function public.place_order(p_request_id uuid, p_customer jsonb, p_items jsonb, p_expected_total integer)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := trim(coalesce(p_customer ->> 'name', ''));
  v_phone text := trim(coalesce(p_customer ->> 'phone', ''));
  v_email text := trim(coalesce(p_customer ->> 'email', ''));
  v_address text := trim(coalesce(p_customer ->> 'address', ''));
  v_city text := trim(coalesce(p_customer ->> 'city', ''));
  v_state text := trim(coalesce(p_customer ->> 'state', ''));
  v_pin text := trim(coalesce(p_customer ->> 'pin', ''));
  v_token uuid;
  v_order_id bigint;
  v_subtotal integer;
  v_shipping integer;
  v_problem text;
begin
  if p_request_id is null then raise exception 'Please refresh the page and try again.'; end if;
  if length(v_name) not between 1 and 100 then raise exception 'Enter your full name.'; end if;
  if v_phone !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a valid 10 digit mobile number.'; end if;
  if v_email <> '' and (length(v_email) > 200 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then raise exception 'Enter a valid email address, or leave it empty.'; end if;
  if length(v_address) not between 5 and 500 then raise exception 'Enter your complete delivery address.'; end if;
  if length(v_city) not between 1 and 100 then raise exception 'Enter your city.'; end if;
  if length(v_state) not between 1 and 100 then raise exception 'Enter your state.'; end if;
  if v_pin !~ '^[1-9][0-9]{5}$' then raise exception 'Enter a valid 6 digit PIN code.'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Your cart is empty.'; end if;
  if jsonb_array_length(p_items) > 20 then raise exception 'Too many different items in one order.'; end if;

  -- One order at a time per phone, so retries and the daily limit are reliable.
  perform pg_advisory_xact_lock(hashtextextended(v_phone, 0));

  select token into v_token from public.orders where request_id = p_request_id;
  if found then return v_token; end if;

  if (select count(*) from public.orders where phone = v_phone and status <> 'Cancelled' and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'This phone number has reached the limit of 3 orders a day. Please contact us to order more.';
  end if;

  -- Lock the products in a fixed order, so two buyers cannot take the same stock.
  perform 1 from public.products
    where id in (select (i ->> 'id')::uuid from jsonb_array_elements(p_items) i)
    order by id for update;

  if exists (
    select 1 from jsonb_array_elements(p_items) i
    left join public.products p on p.id = (i ->> 'id')::uuid and p.status = 'Published'
    where p.id is null
  ) then raise exception 'An item in your cart is no longer available. Please review your cart.'; end if;

  if exists (select 1 from jsonb_array_elements(p_items) i where coalesce((i ->> 'qty')::integer, 0) not between 1 and 10) then
    raise exception 'You can order between 1 and 10 of each product.';
  end if;

  select p.name into v_problem
    from jsonb_array_elements(p_items) i join public.products p on p.id = (i ->> 'id')::uuid
    where (cardinality(p.sizes) > 0 and not coalesce(i ->> 'size', '') = any (p.sizes))
       or (cardinality(p.sizes) = 0 and coalesce(i ->> 'size', '') <> '')
       or (cardinality(p.colors) > 0 and not coalesce(i ->> 'color', '') = any (p.colors))
       or (cardinality(p.colors) = 0 and coalesce(i ->> 'color', '') <> '')
    limit 1;
  if found then raise exception 'The options for % have changed. Please remove it from your cart and add it again.', v_problem; end if;

  select p.name into v_problem
    from jsonb_array_elements(p_items) i join public.products p on p.id = (i ->> 'id')::uuid
    group by p.id having sum((i ->> 'qty')::integer) > 10 limit 1;
  if found then raise exception 'You can order at most 10 of %.', v_problem; end if;

  select p.name || case when p.stock = 0 then ' has just sold out.' else ' has only ' || p.stock || ' left.' end into v_problem
    from jsonb_array_elements(p_items) i join public.products p on p.id = (i ->> 'id')::uuid
    group by p.id having sum((i ->> 'qty')::integer) > p.stock limit 1;
  if found then raise exception '% Please update your cart.', v_problem; end if;

  select sum(p.price * (i ->> 'qty')::integer) into v_subtotal
    from jsonb_array_elements(p_items) i join public.products p on p.id = (i ->> 'id')::uuid;
  v_shipping := public.shipping_for(v_subtotal);
  if p_expected_total is distinct from v_subtotal + v_shipping then
    raise exception 'A price has changed. Please check the new total and place your order again.';
  end if;

  insert into public.orders (request_id, name, phone, email, address, city, state, pin, subtotal, shipping, total)
    values (p_request_id, v_name, v_phone, v_email, v_address, v_city, v_state, v_pin, v_subtotal, v_shipping, v_subtotal + v_shipping)
    returning id, token into v_order_id, v_token;

  insert into public.order_items (order_id, product_id, name, price, qty, size, color)
    select v_order_id, p.id, p.name, p.price, (i ->> 'qty')::integer, coalesce(i ->> 'size', ''), coalesce(i ->> 'color', '')
    from jsonb_array_elements(p_items) i join public.products p on p.id = (i ->> 'id')::uuid;

  update public.products p set stock = p.stock - t.qty
    from (select product_id, sum(qty)::integer as qty from public.order_items where order_id = v_order_id group by product_id) t
    where p.id = t.product_id;

  return v_token;
end;
$$;

-- What the holder of an order link may see. Phone and email are left out.
create function public.get_order(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'number', o.number, 'created_at', o.created_at, 'status', o.status, 'payment', o.payment, 'method', o.method,
    'name', o.name, 'address', o.address, 'city', o.city, 'state', o.state, 'pin', o.pin,
    'subtotal', o.subtotal, 'shipping', o.shipping, 'total', o.total,
    'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'price', i.price, 'qty', i.qty, 'size', i.size, 'color', i.color) order by i.id)
              from public.order_items i where i.order_id = o.id))
  from public.orders o where o.token = p_token;
$$;

-- Admin functions ------------------------------------------------------------

-- p_expected is the stock the admin was looking at, so an order placed in the
-- meantime is never overwritten.
create function public.set_stock(p_id uuid, p_stock integer, p_expected integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  if p_stock is null or p_stock < 0 then raise exception 'Stock must be 0 or more.'; end if;
  update public.products set stock = p_stock where id = p_id and stock = p_expected;
  if not found then raise exception 'Stock changed while you were editing. Check the new number and try again.'; end if;
end;
$$;

create function public.set_order_status(p_id bigint, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
begin
  if not public.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select status into v_old from public.orders where id = p_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_old = p_status then return; end if;

  if p_status = 'Cancelled' or v_old = 'Cancelled' then
    perform 1 from public.products
      where id in (select product_id from public.order_items where order_id = p_id)
      order by id for update;
  end if;

  if p_status = 'Cancelled' then
    update public.products p set stock = p.stock + t.qty
      from (select product_id, sum(qty)::integer as qty from public.order_items where order_id = p_id group by product_id) t
      where p.id = t.product_id;
  elsif v_old = 'Cancelled' then
    if exists (
      select 1 from (select product_id, sum(qty) as qty from public.order_items where order_id = p_id group by product_id) t
      left join public.products p on p.id = t.product_id
      where p.id is null or p.stock < t.qty
    ) then raise exception 'Not enough stock to reopen this order.'; end if;
    update public.products p set stock = p.stock - t.qty
      from (select product_id, sum(qty)::integer as qty from public.order_items where order_id = p_id group by product_id) t
      where p.id = t.product_id;
  end if;

  update public.orders set status = p_status where id = p_id;
end;
$$;

create function public.set_order_payment(p_id bigint, p_payment text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  update public.orders set payment = p_payment where id = p_id;
  if not found then raise exception 'Order not found.'; end if;
end;
$$;

-- Functions are callable by everyone by default, so close them and open only what's needed.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.place_order(uuid, jsonb, jsonb, integer), public.get_order(uuid) to anon, authenticated;
grant execute on function public.is_admin(), public.set_stock(uuid, integer, integer),
  public.set_order_status(bigint, text), public.set_order_payment(bigint, text) to authenticated;
grant execute on all functions in schema public to service_role;

-- Product images: anyone can view by link, only admins can change ------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Admins read product images" on storage.objects
  for select to authenticated using (bucket_id = 'product-images' and (select public.is_admin()));
create policy "Admins add product images" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-images' and (select public.is_admin()));
create policy "Admins delete product images" on storage.objects
  for delete to authenticated using (bucket_id = 'product-images' and (select public.is_admin()));
