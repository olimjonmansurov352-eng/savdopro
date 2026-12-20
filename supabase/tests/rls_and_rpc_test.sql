-- Local integration test: run after auth_stub.sql and the migrations.
-- Mimics Supabase's default grants, then exercises RLS and the RPCs as two users.
\set ON_ERROR_STOP 1
grant select, insert, update, delete on all tables in schema public to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.uz', '{"store_name":"Do''kon A","full_name":"Ali"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.uz', '{"store_name":"Do''kon B"}');

create temp table t_ids as
select (select store_id from store_members where user_id = '00000000-0000-0000-0000-00000000000a') as store_a,
       (select store_id from store_members where user_id = '00000000-0000-0000-0000-00000000000b') as store_b;
grant select on t_ids to authenticated;

do $$ begin assert (select count(*) from categories) = 8, 'signup trigger should create 4 categories per store'; end $$;

-- ---------- act as user A ----------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';

insert into products (store_id, name, barcode, purchase_price, selling_price, stock_quantity, min_stock)
select store_a, 'Non', '111', 3500, 5000, 10, 3 from t_ids;
insert into products (store_id, name, barcode, purchase_price, selling_price, stock_quantity)
select store_a, 'Sut', '222', 9500, 12000, 2 from t_ids;
insert into customers (store_id, name) select store_a, 'Dilshod' from t_ids;

-- A cannot write into B's store
do $$ begin
  begin
    insert into products (store_id, name) select store_b, 'hack' from t_ids;
    raise exception 'expected RLS violation';
  exception when insufficient_privilege then null; end;
end $$;

-- direct stock edit is blocked
do $$ begin
  begin
    update products set stock_quantity = 999 where name = 'Non';
    raise exception 'expected stock guard';
  exception when raise_exception then
    if sqlerrm = 'expected stock guard' then raise; end if;
  end;
end $$;

-- complete a sale
do $$
declare s uuid; s2 uuid; st numeric; t numeric;
begin
  s := complete_sale((select store_a from t_ids), '10000000-0000-0000-0000-000000000001',
        jsonb_build_array(jsonb_build_object('product_id',(select id from products where name='Non'),'quantity',3),
                          jsonb_build_object('product_id',(select id from products where name='Sut'),'quantity',1)),
        'cash', 1000);
  select total into t from sales where id = s;
  assert t = 3*5000 + 12000 - 1000, 'total wrong: ' || t;
  select stock_quantity into st from products where name = 'Non';
  assert st = 7, 'stock not decreased';
  -- duplicate submission returns same sale and does not decrease stock again
  s2 := complete_sale((select store_a from t_ids), '10000000-0000-0000-0000-000000000001',
        jsonb_build_array(jsonb_build_object('product_id',(select id from products where name='Non'),'quantity',3)), 'cash');
  assert s2 = s, 'idempotency failed';
  select stock_quantity into st from products where name = 'Non';
  assert st = 7, 'duplicate decreased stock';
  assert (select count(*) from inventory_movements where type = 'sale') = 2, 'ledger missing';
end $$;

-- oversell is rejected and nothing changes
do $$
declare st numeric;
begin
  begin
    perform complete_sale((select store_a from t_ids), gen_random_uuid(),
      jsonb_build_array(jsonb_build_object('product_id',(select id from products where name='Sut'),'quantity',5)), 'card');
    raise exception 'expected stock error';
  exception when raise_exception then
    if sqlerrm = 'expected stock error' then raise; end if;
  end;
  select stock_quantity into st from products where name = 'Sut';
  assert st = 1, 'stock changed after failed sale';
  assert (select count(*) from sales) = 1, 'failed sale persisted';
end $$;

-- debt sale + partial payments
do $$
declare c uuid := (select id from customers where name='Dilshod'); bal numeric; p uuid; p2 uuid;
begin
  perform complete_sale((select store_a from t_ids), gen_random_uuid(),
    jsonb_build_array(jsonb_build_object('product_id',(select id from products where name='Non'),'quantity',2)), 'debt', 0, c);
  insert into debts (store_id, customer_id, amount, note) select store_a, c, 5000, 'Qo''lda' from t_ids;
  select balance into bal from customer_balances where customer_id = c;
  assert bal = 15000, 'balance should be 15000, got ' || bal;
  p := record_debt_payment(c, '20000000-0000-0000-0000-000000000001', 12000);
  p2 := record_debt_payment(c, '20000000-0000-0000-0000-000000000001', 12000);
  assert p = p2, 'payment idempotency failed';
  select balance into bal from customer_balances where customer_id = c;
  assert bal = 3000, 'balance should be 3000, got ' || bal;
  assert (select paid_amount from debts where sale_id is not null) = 10000, 'FIFO allocation wrong';
  begin
    perform record_debt_payment(c, gen_random_uuid(), 5000);
    raise exception 'expected overpay error';
  exception when raise_exception then
    if sqlerrm = 'expected overpay error' then raise; end if;
  end;
end $$;

-- stock in / out
do $$
declare n numeric;
begin
  n := adjust_stock((select id from products where name='Sut'), 'in', 10, 9800, 'Yetkazib beruvchi');
  assert n = 11, 'stock in wrong';
  assert (select purchase_price from products where name='Sut') = 9800, 'cost not updated';
  n := adjust_stock((select id from products where name='Sut'), 'out', 1, null, 'Buzilgan');
  assert n = 10;
  begin
    perform adjust_stock((select id from products where name='Sut'), 'out', 100);
    raise exception 'expected negative error';
  exception when raise_exception then
    if sqlerrm = 'expected negative error' then raise; end if;
  end;
end $$;

-- cancel cash sale restores stock
do $$
declare s uuid := (select id from sales where payment_method='cash');
begin
  perform cancel_sale(s);
  assert (select stock_quantity from products where name='Non') = 8, 'cancel did not restore stock';
  assert (select status from sales where id = s) = 'cancelled';
end $$;

-- ---------- act as user B: sees nothing of A ----------
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select count(*) from products) = 0, 'B sees A products';
  assert (select count(*) from sales) = 0, 'B sees A sales';
  assert (select count(*) from customer_balances) = 0, 'B sees A balances';
  assert (select count(*) from stores) = 1, 'B should see only own store';
  begin
    perform complete_sale((select store_a from t_ids), gen_random_uuid(), '[{"product_id":"00000000-0000-0000-0000-000000000000","quantity":1}]', 'cash');
    raise exception 'expected permission error';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
select 'ALL SQL TESTS PASSED' as result;
