-- Allows direct bot-chat checkout and stock-free prototype orders in Sandbox only.
-- The server app is the only role allowed to call the RPC and decides when
-- p_sandbox_test may be true based on MIDTRANS_ENVIRONMENT.

alter table public.orders
  alter column business_connection_id drop not null;

alter table public.orders
  add column if not exists sandbox_test boolean not null default false;

create function public.create_pending_order_v2(
  p_customer_id uuid,
  p_variant_id uuid,
  p_order_number text,
  p_expires_at timestamptz,
  p_telegram_chat_id bigint,
  p_business_connection_id text,
  p_source_update_id bigint,
  p_sandbox_test boolean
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

  if not p_sandbox_test and not exists (
    select 1 from public.product_stocks s
    where s.variant_id = p_variant_id and s.status = 'available'
  ) then
    raise exception 'stock_unavailable' using errcode = 'P0001';
  end if;

  insert into public.orders (
    order_number, customer_id, variant_id, product_name_snapshot, variant_name_snapshot,
    unit_price, quantity, total_amount, telegram_chat_id, business_connection_id,
    source_update_id, sandbox_test, status, expires_at
  ) values (
    p_order_number, p_customer_id, p_variant_id, v_variant.product_name, v_variant.variant_name,
    v_variant.price, 1, v_variant.price, p_telegram_chat_id, p_business_connection_id,
    p_source_update_id, p_sandbox_test, 'pending_payment', p_expires_at
  ) returning * into v_order;

  return v_order;
end;
$$;

revoke all on function public.create_pending_order_v2(uuid, uuid, text, timestamptz, bigint, text, bigint, boolean)
  from public, anon, authenticated;
grant execute on function public.create_pending_order_v2(uuid, uuid, text, timestamptz, bigint, text, bigint, boolean)
  to service_role;
