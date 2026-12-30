-- Business details, edited in Admin > Settings and shown on the public policy pages.
-- The shop takes no orders until every detail is filled in.

create table public.settings (
  id boolean primary key default true check (id), -- only ever one row
  name text not null default '' check (length(name) <= 100),
  address text not null default '' check (length(address) <= 500),
  phone text not null default '' check (length(phone) <= 30),
  email text not null default '' check (length(email) <= 200),
  hours text not null default '' check (length(hours) <= 200),
  delivery_area text not null default '' check (length(delivery_area) <= 300),
  dispatch_time text not null default '' check (length(dispatch_time) <= 100),
  delivery_time text not null default '' check (length(delivery_time) <= 100),
  return_days integer check (return_days between 0 and 365), -- 0: no change-of-mind returns
  return_shipping text not null default '' check (return_shipping in ('', 'customer', 'shop')),
  refund_days integer check (refund_days between 1 and 90),
  court_city text not null default '' check (length(court_city) <= 100),
  ready boolean not null generated always as (
    trim(name) <> '' and trim(address) <> '' and trim(phone) <> '' and trim(email) <> '' and trim(hours) <> ''
    and trim(delivery_area) <> '' and trim(dispatch_time) <> '' and trim(delivery_time) <> ''
    and return_days is not null and return_shipping <> '' and refund_days is not null and trim(court_city) <> ''
  ) stored,
  updated_at timestamptz not null default now()
);
insert into public.settings (name) values ('Che10 Diary');

alter table public.settings enable row level security;
revoke all on public.settings from anon, authenticated;
grant all on public.settings to service_role;
grant select on public.settings to anon, authenticated;
grant update (name, address, phone, email, hours, delivery_area, dispatch_time, delivery_time, return_days, return_shipping, refund_days, court_city) on public.settings to authenticated;
create policy "Anyone reads settings" on public.settings for select to anon, authenticated using (true);
create policy "Admins edit settings" on public.settings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.touch_settings() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
create trigger touch_settings before update on public.settings for each row execute function public.touch_settings();

create function public.require_open_shop() returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.settings where ready) then raise exception 'We are not taking orders yet. Please check back soon.'; end if;
  return new;
end;
$$;
create trigger require_open_shop before insert on public.orders for each row execute function public.require_open_shop();

revoke execute on function public.touch_settings(), public.require_open_shop() from public, anon, authenticated;
