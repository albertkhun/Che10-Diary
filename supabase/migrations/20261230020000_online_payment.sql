-- Online payment through Razorpay.
-- An online order holds its stock for 30 minutes. Only the server (service_role),
-- after checking with Razorpay, can mark it paid.
--   status  'Awaiting payment' -> 'New' once paid, or 'Cancelled' if the time runs out
--   payment 'Pending' -> 'Paid', 'Expired', or 'Needs refund' if the money came too late

alter table public.orders
  drop constraint orders_payment_check,
  drop constraint orders_status_check,
  add constraint orders_payment_check check (payment in ('Paid', 'Unpaid', 'Refunded', 'Pending', 'Expired', 'Needs refund')),
  add constraint orders_status_check check (status in ('Awaiting payment', 'New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled')),
  add column razorpay_order_id text unique,
  add column razorpay_payment_id text unique,
  add column expires_at timestamptz;
create index orders_awaiting on public.orders (expires_at) where status = 'Awaiting payment';

-- Adds (p_sign = 1) or takes (p_sign = -1) an order's items. Returns false, changing nothing, if stock is short.
create function public.move_stock(p_order_id bigint, p_sign integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.products where id in (select product_id from public.order_items where order_id = p_order_id) order by id for update;
  if p_sign < 0 and exists (
    select 1 from (select product_id, sum(qty) as qty from public.order_items where order_id = p_order_id group by product_id) t
    left join public.products p on p.id = t.product_id
    where p.id is null or p.stock < t.qty
  ) then return false; end if;
  update public.products p set stock = p.stock + p_sign * t.qty
    from (select product_id, sum(qty)::integer as qty from public.order_items where order_id = p_order_id group by product_id) t
    where p.id = t.product_id;
  return true;
end;
$$;

-- Server only. Uses place_order for every check, then turns the new order into an online one.
create function public.place_online_order(p_request_id uuid, p_customer jsonb, p_items jsonb, p_expected_total integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_token uuid := public.place_order(p_request_id, p_customer, p_items, p_expected_total);
begin
  -- created_at = now() is true only for an order made in this transaction, not for a repeated request.
  update public.orders set method = 'Online', payment = 'Pending', status = 'Awaiting payment', expires_at = now() + interval '30 minutes'
    where token = v_token and created_at = now() and method = 'Cash on Delivery';
  return v_token;
end;
$$;

-- Server only, called after Razorpay confirms the money was captured. Safe to call many times.
create function public.mark_order_paid(p_razorpay_order_id text, p_razorpay_payment_id text, p_amount_paise bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  select * into o from public.orders where razorpay_order_id = p_razorpay_order_id for update;
  if not found then return 'unknown order'; end if;
  if o.payment not in ('Pending', 'Expired', 'Unpaid') then return 'already done'; end if;
  if p_amount_paise is distinct from o.total::bigint * 100 then return 'wrong amount'; end if;

  if o.status = 'Awaiting payment' or (o.payment = 'Expired' and public.move_stock(o.id, -1)) then
    update public.orders set status = 'New', payment = 'Paid', razorpay_payment_id = p_razorpay_payment_id, expires_at = null where id = o.id;
    return 'paid';
  end if;
  -- Paid after the items sold out, or after an admin cancelled the order.
  update public.orders set payment = 'Needs refund', razorpay_payment_id = p_razorpay_payment_id, expires_at = null where id = o.id;
  return 'needs refund';
end;
$$;

-- Server only. Gives the stock back when payment never came, or could not be started.
create function public.expire_order(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.orders where id = p_id and status = 'Awaiting payment' for update;
  if not found then return; end if;
  perform public.move_stock(p_id, 1);
  update public.orders set status = 'Cancelled', payment = 'Expired', expires_at = null where id = p_id;
end;
$$;

create function public.expire_unpaid_orders() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
begin
  for v_id in select id from public.orders where status = 'Awaiting payment' and expires_at < now() order by id for update skip locked loop
    perform public.expire_order(v_id);
  end loop;
end;
$$;

create or replace function public.set_order_status(p_id bigint, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  if not public.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if o.status = p_status then return; end if;
  if p_status = 'Awaiting payment' then raise exception 'Only a new online order can wait for payment.'; end if;
  if o.status = 'Awaiting payment' and p_status <> 'Cancelled' then raise exception 'This order has not been paid yet.'; end if;

  if p_status = 'Cancelled' then
    perform public.move_stock(p_id, 1);
    update public.orders set status = 'Cancelled', expires_at = null,
      payment = case when o.method <> 'Online' then o.payment when o.payment = 'Paid' then 'Needs refund' when o.payment = 'Pending' then 'Unpaid' else o.payment end
      where id = p_id;
    return;
  end if;

  if o.status = 'Cancelled' then
    if o.method = 'Online' and o.payment <> 'Needs refund' then
      raise exception '%', case when o.payment = 'Refunded' then 'This order was refunded, so it cannot be reopened.' else 'This order was never paid, so it cannot be reopened.' end;
    end if;
    if not public.move_stock(p_id, -1) then raise exception 'Not enough stock to reopen this order.'; end if;
  end if;
  update public.orders set status = p_status, payment = case when o.method = 'Online' and o.payment = 'Needs refund' then 'Paid' else o.payment end where id = p_id;
end;
$$;

create or replace function public.set_order_payment(p_id bigint, p_payment text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  if not public.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if o.payment = p_payment then return; end if;
  if o.method = 'Online' and not (p_payment = 'Refunded' and o.payment in ('Paid', 'Needs refund')) then
    raise exception 'Razorpay sets the payment status of online orders. You can only mark a paid one as Refunded.';
  end if;
  if o.method <> 'Online' and p_payment not in ('Paid', 'Unpaid', 'Refunded') then raise exception 'That payment status is only for online orders.'; end if;
  update public.orders set payment = p_payment where id = p_id;
end;
$$;

revoke execute on function public.move_stock(bigint, integer), public.place_online_order(uuid, jsonb, jsonb, integer), public.mark_order_paid(text, text, bigint),
  public.expire_order(bigint), public.expire_unpaid_orders() from public, anon, authenticated;
grant execute on function public.move_stock(bigint, integer), public.place_online_order(uuid, jsonb, jsonb, integer), public.mark_order_paid(text, text, bigint),
  public.expire_order(bigint), public.expire_unpaid_orders() to service_role;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('expire-unpaid-orders', '*/5 * * * *', 'select public.expire_unpaid_orders()');
select cron.schedule('clean-job-history', '30 21 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
