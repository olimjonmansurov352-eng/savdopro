-- =====================================================================
-- SavdoPro — initial schema
-- Tables, constraints, Row Level Security and transactional RPC functions.
-- Every business record belongs to a store; users reach a store only
-- through store_members.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Core: profiles, stores, members
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  phone       text,
  created_at  timestamptz not null default now()
);

create table public.stores (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  owner_id    uuid not null references auth.users (id) on delete cascade,
  currency    text not null default 'UZS',
  address     text,
  created_at  timestamptz not null default now()
);

create table public.store_members (
  store_id    uuid not null references public.stores (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null default 'owner' check (role in ('owner', 'manager', 'cashier')),
  created_at  timestamptz not null default now(),
  primary key (store_id, user_id)
);
create index store_members_user_idx on public.store_members (user_id);

-- Membership helpers. SECURITY DEFINER so RLS policies can call them without
-- recursing into store_members' own policies.
create or replace function public.is_store_member(p_store_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.store_members
    where store_id = p_store_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_store_admin(p_store_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.store_members
    where store_id = p_store_id and user_id = auth.uid() and role in ('owner', 'manager')
  );
$$;

-- ---------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores (id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  created_at  timestamptz not null default now(),
  unique (store_id, name)
);

create table public.products (
  id              uuid primary key default gen_random_uuid(),
  store_id        uuid not null references public.stores (id) on delete cascade,
  category_id     uuid references public.categories (id) on delete set null,
  name            text not null check (length(trim(name)) > 0),
  barcode         text,
  unit            text not null default 'dona',
  purchase_price  numeric(14,2) not null default 0 check (purchase_price >= 0),
  selling_price   numeric(14,2) not null default 0 check (selling_price >= 0),
  stock_quantity  numeric(14,3) not null default 0 check (stock_quantity >= 0),  -- never negative
  min_stock       numeric(14,3) not null default 0 check (min_stock >= 0),
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index products_store_idx on public.products (store_id);
create unique index products_store_barcode_uidx
  on public.products (store_id, barcode) where barcode is not null and barcode <> '';

-- ---------------------------------------------------------------------
-- Customers & debts
-- ---------------------------------------------------------------------
create table public.customers (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores (id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  phone       text,
  note        text,
  created_at  timestamptz not null default now()
);
create index customers_store_idx on public.customers (store_id);

-- ---------------------------------------------------------------------
-- Sales
-- ---------------------------------------------------------------------
create table public.sales (
  id                 uuid primary key default gen_random_uuid(),
  store_id           uuid not null references public.stores (id) on delete cascade,
  customer_id        uuid references public.customers (id) on delete set null,
  cashier_id         uuid references auth.users (id) on delete set null,
  client_request_id  uuid not null,                     -- idempotency key from the client
  status             text not null default 'completed' check (status in ('completed', 'cancelled')),
  payment_method     text not null check (payment_method in ('cash', 'card', 'debt')),
  subtotal           numeric(14,2) not null check (subtotal >= 0),
  discount           numeric(14,2) not null default 0 check (discount >= 0),
  total              numeric(14,2) not null check (total >= 0),
  cost_total         numeric(14,2) not null default 0 check (cost_total >= 0),
  paid_amount        numeric(14,2),
  note               text,
  created_at         timestamptz not null default now(),
  unique (store_id, client_request_id),
  check (discount <= subtotal),
  check (total = subtotal - discount)
);
create index sales_store_created_idx on public.sales (store_id, created_at desc);

create table public.sale_items (
  id            uuid primary key default gen_random_uuid(),
  store_id      uuid not null references public.stores (id) on delete cascade,
  sale_id       uuid not null references public.sales (id) on delete cascade,
  product_id    uuid references public.products (id) on delete set null,
  product_name  text not null,                         -- snapshot
  quantity      numeric(14,3) not null check (quantity > 0),
  unit_price    numeric(14,2) not null check (unit_price >= 0),
  unit_cost     numeric(14,2) not null default 0 check (unit_cost >= 0),  -- snapshot of purchase price
  line_total    numeric(14,2) not null check (line_total >= 0)
);
create index sale_items_sale_idx on public.sale_items (sale_id);
create index sale_items_store_idx on public.sale_items (store_id);

create table public.debts (
  id           uuid primary key default gen_random_uuid(),
  store_id     uuid not null references public.stores (id) on delete cascade,
  customer_id  uuid not null references public.customers (id) on delete cascade,
  sale_id      uuid references public.sales (id) on delete set null,
  amount       numeric(14,2) not null check (amount > 0),
  paid_amount  numeric(14,2) not null default 0 check (paid_amount >= 0),
  due_date     date,
  note         text,
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (paid_amount <= amount)
);
create index debts_customer_idx on public.debts (customer_id);
create index debts_store_idx on public.debts (store_id);

create table public.debt_payments (
  id                 uuid primary key default gen_random_uuid(),
  store_id           uuid not null references public.stores (id) on delete cascade,
  customer_id        uuid not null references public.customers (id) on delete cascade,
  client_request_id  uuid not null,
  amount             numeric(14,2) not null check (amount > 0),
  method             text not null default 'cash' check (method in ('cash', 'card')),
  note               text,
  created_by         uuid references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  unique (store_id, client_request_id)
);
create index debt_payments_customer_idx on public.debt_payments (customer_id);

-- ---------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------
create table public.expenses (
  id            uuid primary key default gen_random_uuid(),
  store_id      uuid not null references public.stores (id) on delete cascade,
  category      text not null default 'Boshqa',
  amount        numeric(14,2) not null check (amount > 0),
  description   text,
  expense_date  date not null default current_date,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index expenses_store_date_idx on public.expenses (store_id, expense_date desc);

-- ---------------------------------------------------------------------
-- Inventory movements (ledger of every stock change)
-- ---------------------------------------------------------------------
create table public.inventory_movements (
  id              uuid primary key default gen_random_uuid(),
  store_id        uuid not null references public.stores (id) on delete cascade,
  product_id      uuid references public.products (id) on delete set null,
  product_name    text not null,
  type            text not null check (type in ('in', 'out', 'sale', 'return', 'adjustment')),
  quantity        numeric(14,3) not null check (quantity > 0),   -- always positive; type gives direction
  stock_after     numeric(14,3) not null check (stock_after >= 0),
  unit_cost       numeric(14,2),
  reference_id    uuid,                                          -- e.g. sale id
  note            text,
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now()
);
create index inventory_movements_store_idx on public.inventory_movements (store_id, created_at desc);

-- ---------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------
create or replace view public.customer_balances
with (security_invoker = true) as
select
  c.id as customer_id,
  c.store_id,
  coalesce(d.total_debt, 0)                         as total_debt,
  coalesce(p.total_paid, 0)                         as total_paid,
  coalesce(d.total_debt, 0) - coalesce(p.total_paid, 0) as balance
from public.customers c
left join (select customer_id, sum(amount) total_debt from public.debts group by customer_id) d
  on d.customer_id = c.id
left join (select customer_id, sum(amount) total_paid from public.debt_payments group by customer_id) p
  on p.customer_id = c.id;

-- ---------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger products_touch before update on public.products
for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- New user → profile + store + owner membership
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_store_id uuid;
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'phone');

  insert into public.stores (name, owner_id)
  values (coalesce(nullif(trim(new.raw_user_meta_data ->> 'store_name'), ''), 'Mening do''konim'), new.id)
  returning id into v_store_id;

  insert into public.store_members (store_id, user_id, role) values (v_store_id, new.id, 'owner');

  insert into public.categories (store_id, name)
  select v_store_id, n from unnest(array['Oziq-ovqat', 'Ichimliklar', 'Maishiy kimyo', 'Boshqa']) as n;

  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles            enable row level security;
alter table public.stores              enable row level security;
alter table public.store_members       enable row level security;
alter table public.categories          enable row level security;
alter table public.products            enable row level security;
alter table public.customers           enable row level security;
alter table public.sales               enable row level security;
alter table public.sale_items          enable row level security;
alter table public.debts               enable row level security;
alter table public.debt_payments       enable row level security;
alter table public.expenses            enable row level security;
alter table public.inventory_movements enable row level security;

-- profiles: own row only
create policy profiles_select on public.profiles for select using (id = auth.uid());
create policy profiles_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- stores: members read, admins update
create policy stores_select on public.stores for select using (public.is_store_member(id));
create policy stores_update on public.stores for update
  using (public.is_store_admin(id)) with check (public.is_store_admin(id));

-- store_members: see members of your stores; only owners manage
create policy members_select on public.store_members for select using (public.is_store_member(store_id));
create policy members_admin on public.store_members for all
  using (exists (select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from public.stores s where s.id = store_id and s.owner_id = auth.uid()));

-- Generic member policies for catalogue, customers, expenses, debts (read/write by members)
create policy categories_rw on public.categories for all
  using (public.is_store_member(store_id)) with check (public.is_store_member(store_id));

create policy products_select on public.products for select using (public.is_store_member(store_id));
create policy products_insert on public.products for insert with check (public.is_store_member(store_id));
create policy products_update on public.products for update
  using (public.is_store_member(store_id)) with check (public.is_store_member(store_id));
create policy products_delete on public.products for delete using (public.is_store_admin(store_id));

create policy customers_rw on public.customers for all
  using (public.is_store_member(store_id)) with check (public.is_store_member(store_id));

create policy expenses_select on public.expenses for select using (public.is_store_member(store_id));
create policy expenses_insert on public.expenses for insert with check (public.is_store_member(store_id));
create policy expenses_update on public.expenses for update
  using (public.is_store_admin(store_id)) with check (public.is_store_admin(store_id));
create policy expenses_delete on public.expenses for delete using (public.is_store_admin(store_id));

-- Debts may be recorded manually by members; payments only via RPC.
create policy debts_select on public.debts for select using (public.is_store_member(store_id));
create policy debts_insert on public.debts for insert
  with check (public.is_store_member(store_id) and paid_amount = 0);

-- Sales, sale items, payments and stock ledger are read-only for clients:
-- writes happen exclusively through the SECURITY DEFINER functions below.
create policy sales_select on public.sales for select using (public.is_store_member(store_id));
create policy sale_items_select on public.sale_items for select using (public.is_store_member(store_id));
create policy debt_payments_select on public.debt_payments for select using (public.is_store_member(store_id));
create policy inventory_select on public.inventory_movements for select using (public.is_store_member(store_id));

-- Stock quantity must not be edited directly by clients (only through RPCs).
create or replace function public.guard_stock_quantity()
returns trigger language plpgsql as $$
begin
  -- Inside the SECURITY DEFINER RPCs current_user is the function owner;
  -- direct API calls run as the anon/authenticated roles.
  if current_user in ('anon', 'authenticated')
     and new.stock_quantity is distinct from old.stock_quantity then
    raise exception 'Qoldiqni faqat ombor operatsiyalari orqali o''zgartirish mumkin'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger products_guard_stock before update on public.products
for each row execute function public.guard_stock_quantity();

-- Initial stock on product creation is written to the ledger.
create or replace function public.log_initial_stock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.stock_quantity > 0 then
    insert into public.inventory_movements (store_id, product_id, product_name, type, quantity, stock_after, unit_cost, note, created_by)
    values (new.store_id, new.id, new.name, 'in', new.stock_quantity, new.stock_quantity, new.purchase_price, 'Boshlang''ich qoldiq', auth.uid());
  end if;
  return new;
end $$;

create trigger products_initial_stock after insert on public.products
for each row execute function public.log_initial_stock();

-- =====================================================================
-- RPC: complete_sale
-- Atomic: validates stock with row locks, inserts sale + items, decreases
-- stock, writes the ledger, records a debt for 'debt' payments.
-- Idempotent on (store_id, client_request_id).
--   p_items: [{"product_id": uuid, "quantity": number}]
-- Prices are taken from the products table, never from the client.
-- =====================================================================
create or replace function public.complete_sale(
  p_store_id          uuid,
  p_client_request_id uuid,
  p_items             jsonb,
  p_payment_method    text,
  p_discount          numeric default 0,
  p_customer_id       uuid default null,
  p_paid_amount       numeric default null,
  p_note              text default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_sale_id   uuid;
  v_item      record;
  v_product   public.products%rowtype;
  v_subtotal  numeric(14,2) := 0;
  v_cost      numeric(14,2) := 0;
  v_discount  numeric(14,2) := round(coalesce(p_discount, 0), 2);
  v_total     numeric(14,2);
  v_new_stock numeric(14,3);
begin
  if auth.uid() is null or not public.is_store_member(p_store_id) then
    raise exception 'Ruxsat yo''q' using errcode = '42501';
  end if;

  -- Duplicate submission → return the original sale.
  select id into v_sale_id from public.sales
  where store_id = p_store_id and client_request_id = p_client_request_id;
  if found then
    return v_sale_id;
  end if;

  if p_payment_method not in ('cash', 'card', 'debt') then
    raise exception 'Noto''g''ri to''lov turi' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Savat bo''sh' using errcode = '22023';
  end if;
  if v_discount < 0 then
    raise exception 'Chegirma manfiy bo''lishi mumkin emas' using errcode = '22023';
  end if;
  if p_payment_method = 'debt' then
    if p_customer_id is null or not exists (
      select 1 from public.customers where id = p_customer_id and store_id = p_store_id) then
      raise exception 'Nasiya uchun mijozni tanlang' using errcode = '22023';
    end if;
  end if;

  v_sale_id := gen_random_uuid();

  -- Aggregate duplicate product lines, lock products in a stable order.
  create temporary table if not exists _sale_lines (product_id uuid primary key, quantity numeric(14,3)) on commit drop;
  truncate _sale_lines;
  insert into _sale_lines (product_id, quantity)
  select (e ->> 'product_id')::uuid, sum((e ->> 'quantity')::numeric)
  from jsonb_array_elements(p_items) e
  group by 1;

  if exists (select 1 from _sale_lines where quantity is null or quantity <= 0) then
    raise exception 'Miqdor musbat bo''lishi kerak' using errcode = '22023';
  end if;

  perform 1 from public.products p
  join _sale_lines l on l.product_id = p.id
  where p.store_id = p_store_id
  order by p.id
  for update of p;

  for v_item in select * from _sale_lines order by product_id loop
    select * into v_product from public.products
    where id = v_item.product_id and store_id = p_store_id;
    if not found then
      raise exception 'Mahsulot topilmadi' using errcode = 'P0002';
    end if;
    if v_product.stock_quantity < v_item.quantity then
      raise exception 'Omborda yetarli emas: % (qoldiq %)', v_product.name, v_product.stock_quantity
        using errcode = 'P0001';
    end if;
    v_subtotal := v_subtotal + round(v_product.selling_price * v_item.quantity, 2);
    v_cost     := v_cost + round(v_product.purchase_price * v_item.quantity, 2);
  end loop;

  if v_discount > v_subtotal then
    raise exception 'Chegirma jami summadan katta' using errcode = '22023';
  end if;
  v_total := v_subtotal - v_discount;

  insert into public.sales (id, store_id, customer_id, cashier_id, client_request_id, payment_method,
                            subtotal, discount, total, cost_total, paid_amount, note)
  values (v_sale_id, p_store_id, p_customer_id, auth.uid(), p_client_request_id, p_payment_method,
          v_subtotal, v_discount, v_total, v_cost, p_paid_amount, p_note);

  for v_item in select * from _sale_lines order by product_id loop
    select * into v_product from public.products where id = v_item.product_id;

    insert into public.sale_items (store_id, sale_id, product_id, product_name, quantity, unit_price, unit_cost, line_total)
    values (p_store_id, v_sale_id, v_product.id, v_product.name, v_item.quantity,
            v_product.selling_price, v_product.purchase_price, round(v_product.selling_price * v_item.quantity, 2));

    update public.products set stock_quantity = stock_quantity - v_item.quantity
    where id = v_product.id
    returning stock_quantity into v_new_stock;

    insert into public.inventory_movements (store_id, product_id, product_name, type, quantity, stock_after, unit_cost, reference_id, created_by)
    values (p_store_id, v_product.id, v_product.name, 'sale', v_item.quantity, v_new_stock, v_product.purchase_price, v_sale_id, auth.uid());
  end loop;

  if p_payment_method = 'debt' and v_total > 0 then
    insert into public.debts (store_id, customer_id, sale_id, amount, note, created_by)
    values (p_store_id, p_customer_id, v_sale_id, v_total, 'Nasiya savdo', auth.uid());
  end if;

  return v_sale_id;
end $$;

-- =====================================================================
-- RPC: cancel_sale — returns stock, removes unpaid sale debt.
-- =====================================================================
create or replace function public.cancel_sale(p_sale_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_sale  public.sales%rowtype;
  v_item  record;
  v_new   numeric(14,3);
  v_debt  public.debts%rowtype;
begin
  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then
    raise exception 'Sotuv topilmadi' using errcode = 'P0002';
  end if;
  if auth.uid() is null or not public.is_store_admin(v_sale.store_id) then
    raise exception 'Ruxsat yo''q' using errcode = '42501';
  end if;
  if v_sale.status = 'cancelled' then
    return;
  end if;

  select * into v_debt from public.debts where sale_id = p_sale_id for update;
  if found and v_debt.paid_amount > 0 then
    raise exception 'Bu nasiya bo''yicha to''lov qilingan, bekor qilib bo''lmaydi' using errcode = 'P0001';
  end if;
  for v_item in select * from public.sale_items where sale_id = p_sale_id and product_id is not null loop
    update public.products set stock_quantity = stock_quantity + v_item.quantity
    where id = v_item.product_id returning stock_quantity into v_new;
    if found then
      insert into public.inventory_movements (store_id, product_id, product_name, type, quantity, stock_after, reference_id, note, created_by)
      values (v_sale.store_id, v_item.product_id, v_item.product_name, 'return', v_item.quantity, v_new, p_sale_id, 'Sotuv bekor qilindi', auth.uid());
    end if;
  end loop;

  delete from public.debts where sale_id = p_sale_id;
  update public.sales set status = 'cancelled' where id = p_sale_id;
end $$;

-- =====================================================================
-- RPC: adjust_stock — stock-in / stock-out / adjustment with ledger.
--   p_type: 'in' | 'out'
-- =====================================================================
create or replace function public.adjust_stock(
  p_product_id uuid,
  p_type       text,
  p_quantity   numeric,
  p_unit_cost  numeric default null,
  p_note       text default null
) returns numeric
language plpgsql security definer set search_path = public
as $$
declare
  v_product public.products%rowtype;
  v_new     numeric(14,3);
begin
  select * into v_product from public.products where id = p_product_id for update;
  if not found then
    raise exception 'Mahsulot topilmadi' using errcode = 'P0002';
  end if;
  if auth.uid() is null or not public.is_store_member(v_product.store_id) then
    raise exception 'Ruxsat yo''q' using errcode = '42501';
  end if;
  if p_type not in ('in', 'out') then
    raise exception 'Noto''g''ri operatsiya turi' using errcode = '22023';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Miqdor musbat bo''lishi kerak' using errcode = '22023';
  end if;

  if p_type = 'in' then
    v_new := v_product.stock_quantity + p_quantity;
  else
    v_new := v_product.stock_quantity - p_quantity;
    if v_new < 0 then
      raise exception 'Omborda yetarli emas: % (qoldiq %)', v_product.name, v_product.stock_quantity
        using errcode = 'P0001';
    end if;
  end if;
  update public.products
     set stock_quantity = v_new,
         purchase_price = case when p_type = 'in' and p_unit_cost is not null and p_unit_cost >= 0
                               then p_unit_cost else purchase_price end
   where id = p_product_id;

  insert into public.inventory_movements (store_id, product_id, product_name, type, quantity, stock_after, unit_cost, note, created_by)
  values (v_product.store_id, v_product.id, v_product.name, p_type, p_quantity, v_new,
          coalesce(p_unit_cost, v_product.purchase_price), p_note, auth.uid());

  return v_new;
end $$;

-- =====================================================================
-- RPC: record_debt_payment — partial or full payment, allocated FIFO to
-- the customer's open debts. Idempotent on (store_id, client_request_id).
-- =====================================================================
create or replace function public.record_debt_payment(
  p_customer_id       uuid,
  p_client_request_id uuid,
  p_amount            numeric,
  p_method            text default 'cash',
  p_note              text default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_customer  public.customers%rowtype;
  v_payment   uuid;
  v_balance   numeric(14,2);
  v_left      numeric(14,2) := round(coalesce(p_amount, 0), 2);
  v_debt      record;
  v_apply     numeric(14,2);
begin
  select * into v_customer from public.customers where id = p_customer_id;
  if not found then
    raise exception 'Mijoz topilmadi' using errcode = 'P0002';
  end if;
  if auth.uid() is null or not public.is_store_member(v_customer.store_id) then
    raise exception 'Ruxsat yo''q' using errcode = '42501';
  end if;

  select id into v_payment from public.debt_payments
  where store_id = v_customer.store_id and client_request_id = p_client_request_id;
  if found then
    return v_payment;
  end if;

  if v_left <= 0 then
    raise exception 'Summa musbat bo''lishi kerak' using errcode = '22023';
  end if;
  if p_method not in ('cash', 'card') then
    raise exception 'Noto''g''ri to''lov turi' using errcode = '22023';
  end if;

  -- Lock this customer's open debts.
  select coalesce(sum(amount - paid_amount), 0) into v_balance
  from (select amount, paid_amount from public.debts
        where customer_id = p_customer_id and paid_amount < amount
        for update) d;

  if v_left > v_balance then
    raise exception 'To''lov qarzdan katta (qarz: %)', v_balance using errcode = 'P0001';
  end if;

  insert into public.debt_payments (store_id, customer_id, client_request_id, amount, method, note, created_by)
  values (v_customer.store_id, p_customer_id, p_client_request_id, v_left, p_method, p_note, auth.uid())
  returning id into v_payment;

  for v_debt in
    select id, amount - paid_amount as open from public.debts
    where customer_id = p_customer_id and paid_amount < amount
    order by created_at, id
  loop
    exit when v_left <= 0;
    v_apply := least(v_left, v_debt.open);
    update public.debts set paid_amount = paid_amount + v_apply where id = v_debt.id;
    v_left := v_left - v_apply;
  end loop;

  return v_payment;
end $$;

-- ---------------------------------------------------------------------
-- Grants: RPCs callable by signed-in users only.
-- ---------------------------------------------------------------------
revoke all on function public.complete_sale(uuid, uuid, jsonb, text, numeric, uuid, numeric, text) from public, anon;
revoke all on function public.cancel_sale(uuid) from public, anon;
revoke all on function public.adjust_stock(uuid, text, numeric, numeric, text) from public, anon;
revoke all on function public.record_debt_payment(uuid, uuid, numeric, text, text) from public, anon;
grant execute on function public.complete_sale(uuid, uuid, jsonb, text, numeric, uuid, numeric, text) to authenticated;
grant execute on function public.cancel_sale(uuid) to authenticated;
grant execute on function public.adjust_stock(uuid, text, numeric, numeric, text) to authenticated;
grant execute on function public.record_debt_payment(uuid, uuid, numeric, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Table grants for the API roles. Newer Supabase projects may not grant
-- these automatically; RLS policies above still decide which rows are visible.
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.customer_balances to authenticated;
revoke all on all tables in schema public from anon;
