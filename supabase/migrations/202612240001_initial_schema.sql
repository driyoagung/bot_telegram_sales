create extension if not exists pgcrypto;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  description text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null check (length(trim(name)) between 1 and 160),
  description text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index products_active_category_idx
  on public.products(category_id, name) where is_active = true;

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  name text not null check (length(trim(name)) between 1 and 160),
  price bigint not null check (price > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index product_variants_active_product_idx
  on public.product_variants(product_id, price) where is_active = true;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  telegram_user_id bigint not null unique,
  chat_id bigint not null,
  first_name text,
  username text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid not null references public.customers(id) on delete restrict,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  product_name_snapshot text not null,
  variant_name_snapshot text not null,
  unit_price bigint not null check (unit_price > 0),
  quantity integer not null default 1 check (quantity = 1),
  total_amount bigint not null check (total_amount > 0),
  telegram_chat_id bigint not null,
  business_connection_id text not null,
  source_update_id bigint not null unique,
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'paid', 'processing', 'delivered', 'expired', 'cancelled', 'delivery_failed')),
  expires_at timestamptz not null,
  delivery_attempted_at timestamptz,
  delivery_message_id bigint,
  delivery_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_customer_created_idx on public.orders(customer_id, created_at desc);
create index orders_pending_expiry_idx on public.orders(expires_at) where status = 'pending_payment';

create table public.product_stocks (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  delivery_payload text not null check (length(delivery_payload) > 0),
  status text not null default 'available' check (status in ('available', 'reserved', 'delivered')),
  reserved_order_id uuid references public.orders(id) on delete restrict,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'available' and reserved_order_id is null and delivered_at is null)
    or (status = 'reserved' and reserved_order_id is not null and delivered_at is null)
    or (status = 'delivered' and reserved_order_id is not null and delivered_at is not null))
);

create index product_stocks_available_variant_idx
  on public.product_stocks(variant_id, created_at) where status = 'available';
create unique index product_stocks_one_reserved_item_per_order_idx
  on public.product_stocks(reserved_order_id) where reserved_order_id is not null;

create table public.telegram_connections (
  id uuid primary key default gen_random_uuid(),
  business_connection_id text not null unique,
  user_chat_id bigint,
  is_enabled boolean not null default false,
  rights jsonb not null default '{}'::jsonb,
  connected_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  provider text not null check (provider = 'midtrans'),
  provider_reference text unique,
  amount bigint not null check (amount > 0),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'expired', 'failed', 'refunded')),
  payment_url_or_payload text,
  expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  status text not null default 'processing' check (status in ('processing', 'processed', 'failed')),
  attempt_count integer not null default 1 check (attempt_count > 0),
  locked_until timestamptz not null default (now() + interval '2 minutes'),
  last_error text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(provider, event_id)
);

create index webhook_events_retry_idx on public.webhook_events(status, locked_until);

create function public.claim_webhook_event(p_provider text, p_event_id text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_claimed_id uuid;
begin
  insert into public.webhook_events(provider, event_id, status, attempt_count, locked_until)
  values (p_provider, p_event_id, 'processing', 1, now() + interval '2 minutes')
  on conflict (provider, event_id) do update
    set status = 'processing',
        attempt_count = public.webhook_events.attempt_count + 1,
        locked_until = now() + interval '2 minutes',
        last_error = null,
        updated_at = now()
    where public.webhook_events.status in ('failed', 'processing')
      and public.webhook_events.locked_until < now()
      and public.webhook_events.attempt_count < 5
  returning id into v_claimed_id;

  return v_claimed_id is not null;
end;
$$;

create function public.finish_webhook_event(
  p_provider text,
  p_event_id text,
  p_success boolean,
  p_error text default null
)
returns void
language sql
security definer
set search_path = pg_catalog, public
as $$
  update public.webhook_events
  set status = case when p_success then 'processed' else 'failed' end,
      processed_at = case when p_success then now() else null end,
      locked_until = now(),
      last_error = case when p_success then null else left(coalesce(p_error, 'Processing failed'), 500) end,
      updated_at = now()
  where provider = p_provider and event_id = p_event_id;
$$;

create function public.create_pending_order(
  p_customer_id uuid,
  p_variant_id uuid,
  p_order_number text,
  p_expires_at timestamptz,
  p_telegram_chat_id bigint,
  p_business_connection_id text,
  p_source_update_id bigint
)
returns public.orders
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_variant record;
  v_order public.orders;
begin
  select * into v_order
  from public.orders
  where source_update_id = p_source_update_id
  for update;
  if found then
    return v_order;
  end if;

  select pv.id, pv.name as variant_name, pv.price, p.name as product_name
    into v_variant
  from public.product_variants pv
  join public.products p on p.id = pv.product_id
  join public.categories c on c.id = p.category_id
  where pv.id = p_variant_id and pv.is_active and p.is_active and c.is_active
  for share of pv, p, c;

  if not found then
    raise exception 'variant_unavailable' using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from public.product_stocks s
    where s.variant_id = p_variant_id and s.status = 'available'
  ) then
    raise exception 'stock_unavailable' using errcode = 'P0001';
  end if;

  insert into public.orders (
    order_number, customer_id, variant_id, product_name_snapshot, variant_name_snapshot,
    unit_price, quantity, total_amount, telegram_chat_id, business_connection_id, source_update_id,
    status, expires_at
  ) values (
    p_order_number, p_customer_id, p_variant_id, v_variant.product_name, v_variant.variant_name,
    v_variant.price, 1, v_variant.price, p_telegram_chat_id, p_business_connection_id, p_source_update_id,
    'pending_payment', p_expires_at
  ) returning * into v_order;

  return v_order;
end;
$$;

create function public.apply_midtrans_notification(
  p_order_number text,
  p_amount bigint,
  p_transaction_status text,
  p_provider_reference text,
  p_paid_at timestamptz default null
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
  v_payment public.payments;
  v_order_status text;
begin
  select * into v_order from public.orders where order_number = p_order_number for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0001';
  end if;

  select * into v_payment from public.payments where order_id = v_order.id for update;
  if not found then
    raise exception 'payment_not_found' using errcode = 'P0001';
  end if;
  if v_payment.amount <> p_amount or v_order.total_amount <> p_amount then
    raise exception 'amount_mismatch' using errcode = 'P0001';
  end if;
  if v_payment.provider_reference is not null and p_provider_reference is not null
    and v_payment.provider_reference <> p_provider_reference then
    raise exception 'provider_reference_mismatch' using errcode = 'P0001';
  end if;

  if p_transaction_status in ('settlement', 'capture') then
    update public.payments
    set status = 'paid',
        provider_reference = coalesce(p_provider_reference, provider_reference),
        paid_at = coalesce(p_paid_at, now()),
        updated_at = now()
    where id = v_payment.id and status <> 'refunded';

    if v_order.status = 'pending_payment' then
      if v_order.expires_at <= now() then
        update public.orders set status = 'expired', updated_at = now() where id = v_order.id;
      else
        update public.orders set status = 'paid', updated_at = now() where id = v_order.id;
      end if;
    end if;
  elsif p_transaction_status = 'expire' then
    update public.payments
    set status = case when status = 'paid' then status else 'expired' end,
        provider_reference = coalesce(p_provider_reference, provider_reference),
        updated_at = now()
    where id = v_payment.id;
    update public.orders set status = 'expired', updated_at = now()
    where id = v_order.id and status = 'pending_payment';
  elsif p_transaction_status in ('deny', 'cancel', 'failure') then
    update public.payments
    set status = case when status in ('paid', 'refunded') then status else 'failed' end,
        provider_reference = coalesce(p_provider_reference, provider_reference),
        updated_at = now()
    where id = v_payment.id;
    update public.orders set status = 'cancelled', updated_at = now()
    where id = v_order.id and status = 'pending_payment';
  elsif p_transaction_status in ('refund', 'partial_refund') then
    update public.payments set status = 'refunded', updated_at = now() where id = v_payment.id;
  else
    update public.payments
    set status = case when status in ('paid', 'refunded') then status else 'pending' end,
        provider_reference = coalesce(p_provider_reference, provider_reference),
        updated_at = now()
    where id = v_payment.id;
  end if;

  select status into v_order_status from public.orders where id = v_order.id;
  return v_order_status;
end;
$$;

create function public.reserve_paid_order_stock(p_order_id uuid)
returns table(result text, stock_id uuid, delivery_payload text)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order public.orders;
  v_stock public.product_stocks;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    return query select 'not_found'::text, null::uuid, null::text;
    return;
  end if;

  if v_order.status = 'delivered' then
    return query select 'already_delivered'::text, null::uuid, null::text;
    return;
  end if;
  if v_order.status = 'processing' or v_order.delivery_attempted_at is not null then
    return query select 'already_attempted'::text, null::uuid, null::text;
    return;
  end if;
  if v_order.status <> 'paid' then
    return query select 'not_paid'::text, null::uuid, null::text;
    return;
  end if;
  if v_order.expires_at <= now() then
    update public.orders set status = 'expired', updated_at = now() where id = v_order.id;
    return query select 'expired'::text, null::uuid, null::text;
    return;
  end if;

  select * into v_stock from public.product_stocks
  where variant_id = v_order.variant_id and status = 'available'
  order by created_at asc
  limit 1
  for update skip locked;

  if not found then
    update public.orders
    set status = 'delivery_failed', delivery_error = 'No available stock after payment', updated_at = now()
    where id = v_order.id;
    return query select 'no_stock'::text, null::uuid, null::text;
    return;
  end if;

  update public.product_stocks
  set status = 'reserved', reserved_order_id = v_order.id, updated_at = now()
  where id = v_stock.id;
  update public.orders
  set status = 'processing', delivery_attempted_at = now(), delivery_error = null, updated_at = now()
  where id = v_order.id;

  return query select 'reserved'::text, v_stock.id, v_stock.delivery_payload;
end;
$$;

create function public.mark_order_delivered(
  p_order_id uuid,
  p_stock_id uuid,
  p_telegram_message_id bigint
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_updated integer;
  v_order_status text;
begin
  select status into v_order_status
  from public.orders
  where id = p_order_id
  for update;
  if v_order_status <> 'processing' then
    return false;
  end if;

  update public.product_stocks
  set status = 'delivered', delivered_at = now(), updated_at = now()
  where id = p_stock_id and reserved_order_id = p_order_id and status = 'reserved';
  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    return false;
  end if;

  update public.orders
  set status = 'delivered', delivery_message_id = p_telegram_message_id, delivery_error = null, updated_at = now()
  where id = p_order_id and status = 'processing';
  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    raise exception 'order_delivery_state_changed' using errcode = 'P0001';
  end if;
  return v_updated = 1;
end;
$$;

create function public.mark_order_delivery_failed(p_order_id uuid, p_error_code text)
returns void
language sql
security definer
set search_path = pg_catalog, public
as $$
  update public.orders
  set status = 'delivery_failed', delivery_error = left(p_error_code, 200), updated_at = now()
  where id = p_order_id and status = 'processing';
$$;

create function public.expire_customer_orders(p_customer_id uuid)
returns void
language sql
security definer
set search_path = pg_catalog, public
as $$
  update public.orders
  set status = 'expired', updated_at = now()
  where customer_id = p_customer_id and status = 'pending_payment' and expires_at <= now();

  update public.payments p
  set status = 'expired', updated_at = now()
  from public.orders o
  where p.order_id = o.id and o.customer_id = p_customer_id
    and o.status = 'expired' and p.status = 'pending' and p.expires_at <= now();
$$;

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_stocks enable row level security;
alter table public.customers enable row level security;
alter table public.telegram_connections enable row level security;
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.webhook_events enable row level security;

revoke all on public.categories, public.products, public.product_variants, public.product_stocks,
  public.customers, public.telegram_connections, public.orders, public.payments, public.webhook_events
  from anon, authenticated;
revoke all on function public.claim_webhook_event(text, text) from public, anon, authenticated;
revoke all on function public.finish_webhook_event(text, text, boolean, text) from public, anon, authenticated;
revoke all on function public.create_pending_order(uuid, uuid, text, timestamptz, bigint, text, bigint) from public, anon, authenticated;
revoke all on function public.apply_midtrans_notification(text, bigint, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.reserve_paid_order_stock(uuid) from public, anon, authenticated;
revoke all on function public.mark_order_delivered(uuid, uuid, bigint) from public, anon, authenticated;
revoke all on function public.mark_order_delivery_failed(uuid, text) from public, anon, authenticated;
revoke all on function public.expire_customer_orders(uuid) from public, anon, authenticated;
grant all on public.categories, public.products, public.product_variants, public.product_stocks,
  public.customers, public.telegram_connections, public.orders, public.payments, public.webhook_events
  to service_role;
grant execute on function public.claim_webhook_event(text, text) to service_role;
grant execute on function public.finish_webhook_event(text, text, boolean, text) to service_role;
grant execute on function public.create_pending_order(uuid, uuid, text, timestamptz, bigint, text, bigint) to service_role;
grant execute on function public.apply_midtrans_notification(text, bigint, text, text, timestamptz) to service_role;
grant execute on function public.reserve_paid_order_stock(uuid) to service_role;
grant execute on function public.mark_order_delivered(uuid, uuid, bigint) to service_role;
grant execute on function public.mark_order_delivery_failed(uuid, text) to service_role;
grant execute on function public.expire_customer_orders(uuid) to service_role;
