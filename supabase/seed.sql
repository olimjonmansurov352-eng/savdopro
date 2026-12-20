-- =====================================================================
-- SavdoPro — development demo data
-- Run in the Supabase SQL editor AFTER you have registered a user in the
-- app. Fills the most recently created store (or set v_store below).
-- Safe to re-run: it skips stores that already have products.
-- =====================================================================
do $$
declare
  v_store   uuid;
  v_owner   uuid;
  v_cat     record;
  v_day     int;
  v_n       int;
  v_sale    uuid;
  v_p       record;
  v_qty     numeric;
  v_sub     numeric;
  v_cost    numeric;
  v_cust    uuid;
  v_method  text;
  v_at      timestamptz;
begin
  select id, owner_id into v_store, v_owner from public.stores order by created_at desc limit 1;
  if v_store is null then
    raise notice 'No store found. Register a user in the app first.';
    return;
  end if;
  if exists (select 1 from public.products where store_id = v_store) then
    raise notice 'Store % already has products, seed skipped.', v_store;
    return;
  end if;

  insert into public.categories (store_id, name)
  select v_store, n from unnest(array['Oziq-ovqat','Ichimliklar','Sut mahsulotlari','Maishiy kimyo','Shirinliklar']) n
  on conflict (store_id, name) do nothing;

  insert into public.products (store_id, category_id, name, barcode, unit, purchase_price, selling_price, stock_quantity, min_stock)
  select v_store, (select id from public.categories where store_id = v_store and name = x.cat),
         x.name, x.code, x.unit, x.buy, x.sell, x.stock, x.min
  from (values
    ('Coca-Cola 1,5 l',        'Ichimliklar',      '4780000000011', 'dona', 10500, 14000, 48, 10),
    ('Suv "Hydrolife" 1 l',    'Ichimliklar',      '4780000000028', 'dona',  2500,  4000, 60, 12),
    ('Ko''k choy 100 g',       'Ichimliklar',      '4780000000035', 'paket', 6500,  9000, 25,  5),
    ('Non (patir)',            'Oziq-ovqat',       '4780000000042', 'dona',  3500,  5000, 30, 10),
    ('Guruch (lazer)',         'Oziq-ovqat',       '4780000000059', 'kg',   18000, 22000, 40, 10),
    ('Shakar',                 'Oziq-ovqat',       '4780000000066', 'kg',   11000, 13000,  4,  8),
    ('Paxta yog''i 1 l',       'Oziq-ovqat',       '4780000000073', 'litr', 20000, 24000,  3,  5),
    ('Makaron 400 g',          'Oziq-ovqat',       '4780000000080', 'paket', 6000,  8000, 35,  8),
    ('Sut 1 l',                'Sut mahsulotlari', '4780000000097', 'dona',  9500, 12000, 20,  6),
    ('Qatiq 0,5 l',            'Sut mahsulotlari', '4780000000103', 'dona',  6000,  8000, 15,  5),
    ('Tuxum',                  'Oziq-ovqat',       '4780000000110', 'dona',  1250,  1600,120, 30),
    ('Kir yuvish kukuni 1 kg', 'Maishiy kimyo',    '4780000000127', 'paket',24000, 30000, 12,  4),
    ('Sovun',                  'Maishiy kimyo',    '4780000000134', 'dona',  4000,  6000, 22,  6),
    ('Shokolad "Alpen Gold"',  'Shirinliklar',     '4780000000141', 'dona',  9000, 12000, 18,  6)
  ) as x(name, cat, code, unit, buy, sell, stock, min);

  insert into public.customers (store_id, name, phone) values
    (v_store, 'Dilshod aka',  '+998 90 123 45 67'),
    (v_store, 'Malika opa',   '+998 93 555 12 34'),
    (v_store, 'Jasur',        '+998 97 700 00 11');

  -- Sales over the last 14 days (direct inserts; RPCs need a signed-in user).
  for v_day in reverse 13..0 loop
    for v_n in 1..(3 + (random() * 5)::int) loop
      v_sale := gen_random_uuid();
      v_at := date_trunc('day', now()) - make_interval(days => v_day) + make_interval(hours => 9 + (random() * 11)::int, mins => (random() * 59)::int);
      if v_at > now() then v_at := now() - make_interval(mins => v_n * 7); end if;
      v_method := case when random() < 0.6 then 'cash' when random() < 0.85 then 'card' else 'debt' end;
      v_cust := case when v_method = 'debt' then (select id from public.customers where store_id = v_store order by random() limit 1) end;
      v_sub := 0; v_cost := 0;

      insert into public.sales (id, store_id, customer_id, cashier_id, client_request_id, payment_method, subtotal, discount, total, cost_total, created_at)
      values (v_sale, v_store, v_cust, v_owner, gen_random_uuid(), v_method, 0, 0, 0, 0, v_at);

      for v_p in select * from public.products where store_id = v_store order by random() limit (1 + (random() * 3)::int) loop
        v_qty := 1 + (random() * 2)::int;
        insert into public.sale_items (store_id, sale_id, product_id, product_name, quantity, unit_price, unit_cost, line_total)
        values (v_store, v_sale, v_p.id, v_p.name, v_qty, v_p.selling_price, v_p.purchase_price, v_p.selling_price * v_qty);
        v_sub := v_sub + v_p.selling_price * v_qty;
        v_cost := v_cost + v_p.purchase_price * v_qty;
      end loop;

      update public.sales set subtotal = v_sub, total = v_sub, cost_total = v_cost where id = v_sale;
      if v_method = 'debt' then
        insert into public.debts (store_id, customer_id, sale_id, amount, note, created_by, created_at)
        values (v_store, v_cust, v_sale, v_sub, 'Nasiya savdo', v_owner, v_at);
      end if;
    end loop;
  end loop;

  insert into public.expenses (store_id, category, amount, description, expense_date, created_by) values
    (v_store, 'Ijara',          3000000, 'Do''kon ijarasi',          date_trunc('month', current_date)::date, v_owner),
    (v_store, 'Kommunal',        420000, 'Elektr energiyasi',         current_date - 9, v_owner),
    (v_store, 'Ish haqi',       2500000, 'Sotuvchi maoshi',           current_date - 5, v_owner),
    (v_store, 'Transport',       150000, 'Tovar olib kelish',         current_date - 2, v_owner),
    (v_store, 'Boshqa',           60000, 'Paketlar',                  current_date, v_owner);

  raise notice 'Demo data added to store %', v_store;
end $$;
