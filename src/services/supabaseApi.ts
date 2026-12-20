import type { PostgrestError, SupabaseClient, User } from '@supabase/supabase-js'
import type {
  AuthUser, Category, Customer, CustomerWithBalance, Debt, DebtPayment, Expense, InventoryMovement, Product, Sale, SaleItem, Store,
} from '../types'
import type { Api } from './api'

type Row = Record<string, unknown>

const n = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v))
const nn = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))
const s = (v: unknown): string | null => (v === null || v === undefined ? null : String(v))

function check<T>(res: { data: T; error: PostgrestError | null }): T {
  if (res.error) throw res.error
  return res.data
}

const toUser = (u: User): AuthUser => ({
  id: u.id,
  email: u.email ?? '',
  fullName: (u.user_metadata?.full_name as string | undefined) ?? null,
})

const mapProduct = (r: Row): Product => ({
  id: String(r.id),
  store_id: String(r.store_id),
  category_id: s(r.category_id),
  name: String(r.name),
  barcode: s(r.barcode),
  unit: String(r.unit ?? 'dona'),
  purchase_price: n(r.purchase_price),
  selling_price: n(r.selling_price),
  stock_quantity: n(r.stock_quantity),
  min_stock: n(r.min_stock),
  is_active: Boolean(r.is_active ?? true),
  created_at: String(r.created_at),
})

const mapItem = (r: Row): SaleItem => ({
  id: String(r.id),
  sale_id: String(r.sale_id),
  product_id: s(r.product_id),
  product_name: String(r.product_name),
  quantity: n(r.quantity),
  unit_price: n(r.unit_price),
  unit_cost: n(r.unit_cost),
  line_total: n(r.line_total),
})

const mapSale = (r: Row): Sale => ({
  id: String(r.id),
  store_id: String(r.store_id),
  customer_id: s(r.customer_id),
  customer_name: (r.customers as { name?: string } | null)?.name ?? null,
  status: r.status as Sale['status'],
  payment_method: r.payment_method as Sale['payment_method'],
  subtotal: n(r.subtotal),
  discount: n(r.discount),
  total: n(r.total),
  cost_total: n(r.cost_total),
  paid_amount: nn(r.paid_amount),
  note: s(r.note),
  created_at: String(r.created_at),
  items: ((r.sale_items as Row[] | null) ?? []).map(mapItem),
})

const mapExpense = (r: Row): Expense => ({
  id: String(r.id),
  store_id: String(r.store_id),
  category: String(r.category),
  amount: n(r.amount),
  description: s(r.description),
  expense_date: String(r.expense_date),
  created_at: String(r.created_at),
})

const mapCustomer = (r: Row): Customer => ({
  id: String(r.id),
  store_id: String(r.store_id),
  name: String(r.name),
  phone: s(r.phone),
  note: s(r.note),
  created_at: String(r.created_at),
})

const mapDebt = (r: Row): Debt => ({
  id: String(r.id),
  customer_id: String(r.customer_id),
  sale_id: s(r.sale_id),
  amount: n(r.amount),
  paid_amount: n(r.paid_amount),
  due_date: s(r.due_date),
  note: s(r.note),
  created_at: String(r.created_at),
})

const mapPayment = (r: Row): DebtPayment => ({
  id: String(r.id),
  customer_id: String(r.customer_id),
  amount: n(r.amount),
  method: r.method as DebtPayment['method'],
  note: s(r.note),
  created_at: String(r.created_at),
})

const mapMovement = (r: Row): InventoryMovement => ({
  id: String(r.id),
  product_id: s(r.product_id),
  product_name: String(r.product_name),
  type: r.type as InventoryMovement['type'],
  quantity: n(r.quantity),
  stock_after: n(r.stock_after),
  unit_cost: nn(r.unit_cost),
  note: s(r.note),
  created_at: String(r.created_at),
})

const PAGE = 1000

/** PostgREST caps responses (1000 rows by default); page through larger results. */
async function fetchAll(build: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: PostgrestError | null }>, max = 20000) {
  const out: Row[] = []
  for (let from = 0; from < max; from += PAGE) {
    const res = await build(from, from + PAGE - 1)
    if (res.error) throw res.error
    const rows = res.data ?? []
    out.push(...rows)
    if (rows.length < PAGE) break
  }
  return out
}

export function createSupabaseApi(sb: SupabaseClient): Api {
  const withBalances = async (customers: Customer[]): Promise<CustomerWithBalance[]> => {
    if (!customers.length) return []
    const rows = check(
      await sb.from('customer_balances').select('*').in('customer_id', customers.map((c) => c.id)),
    ) as Row[]
    const map = new Map(rows.map((r) => [String(r.customer_id), r]))
    return customers.map((c) => {
      const b = map.get(c.id)
      return { ...c, total_debt: n(b?.total_debt), total_paid: n(b?.total_paid), balance: n(b?.balance) }
    })
  }

  return {
    mode: 'supabase',

    auth: {
      async getUser() {
        const { data } = await sb.auth.getSession()
        return data.session?.user ? toUser(data.session.user) : null
      },
      async signIn(email, password) {
        const { data, error } = await sb.auth.signInWithPassword({ email, password })
        if (error) throw error
        return toUser(data.user)
      },
      async signUp({ email, password, fullName, storeName }) {
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName, store_name: storeName } },
        })
        if (error) throw error
        return { user: data.user ? toUser(data.user) : null, needsConfirmation: !data.session }
      },
      async signOut() {
        const { error } = await sb.auth.signOut()
        if (error) throw error
      },
      onChange(cb) {
        const { data } = sb.auth.onAuthStateChange((_event, session) => cb(session?.user ? toUser(session.user) : null))
        return () => data.subscription.unsubscribe()
      },
    },

    stores: {
      async current() {
        const rows = check(
          await sb.from('store_members').select('role, stores(id, name, currency, address)').order('created_at').limit(1),
        ) as Row[]
        const r = rows[0]
        if (!r?.stores) return null
        const st = r.stores as Row
        return {
          id: String(st.id),
          name: String(st.name),
          currency: String(st.currency ?? 'UZS'),
          address: s(st.address),
          role: r.role as Store['role'],
        }
      },
      async update(id, patch) {
        check(await sb.from('stores').update(patch).eq('id', id))
      },
    },

    categories: {
      async list(storeId) {
        return (check(await sb.from('categories').select('id, store_id, name').eq('store_id', storeId).order('name')) as Row[]).map(
          (r) => ({ id: String(r.id), store_id: String(r.store_id), name: String(r.name) }) as Category,
        )
      },
      async create(storeId, name) {
        const r = check(await sb.from('categories').insert({ store_id: storeId, name: name.trim() }).select().single()) as Row
        return { id: String(r.id), store_id: String(r.store_id), name: String(r.name) }
      },
      async remove(id) {
        check(await sb.from('categories').delete().eq('id', id))
      },
    },

    products: {
      async list(storeId) {
        const rows = await fetchAll((a, b) =>
          sb.from('products').select('*').eq('store_id', storeId).eq('is_active', true).order('name').range(a, b),
        )
        return rows.map(mapProduct)
      },
      async create(storeId, input) {
        const r = check(
          await sb
            .from('products')
            .insert({ ...input, barcode: input.barcode || null, store_id: storeId, stock_quantity: input.stock_quantity ?? 0 })
            .select()
            .single(),
        ) as Row
        return mapProduct(r)
      },
      async update(id, input) {
        // stock_quantity is intentionally not sent: stock changes go through adjust_stock / sales.
        const { stock_quantity: _ignored, ...rest } = input
        void _ignored
        const r = check(await sb.from('products').update({ ...rest, barcode: rest.barcode || null }).eq('id', id).select().single()) as Row
        return mapProduct(r)
      },
      async remove(id) {
        // Products referenced by sales history are archived rather than hard-deleted.
        const { count } = await sb.from('sale_items').select('id', { count: 'exact', head: true }).eq('product_id', id)
        if (count && count > 0) {
          check(await sb.from('products').update({ is_active: false, barcode: null }).eq('id', id))
        } else {
          check(await sb.from('products').delete().eq('id', id))
        }
      },
    },

    sales: {
      async complete(input) {
        const { data, error } = await sb.rpc('complete_sale', {
          p_store_id: input.storeId,
          p_client_request_id: input.requestId,
          p_items: input.items,
          p_payment_method: input.paymentMethod,
          p_discount: input.discount,
          p_customer_id: input.customerId ?? null,
          p_paid_amount: input.paidAmount ?? null,
          p_note: input.note ?? null,
        })
        if (error) throw error
        return String(data)
      },
      async list(storeId, range = {}) {
        const rows = await fetchAll((a, b) => {
          let q = sb.from('sales').select('*, sale_items(*), customers(name)').eq('store_id', storeId)
          if (range.from) q = q.gte('created_at', range.from)
          if (range.to) q = q.lt('created_at', range.to)
          return q.order('created_at', { ascending: false }).range(a, b)
        }, range.limit ?? 20000)
        return rows.slice(0, range.limit ?? rows.length).map(mapSale)
      },
      async get(id) {
        const r = check(await sb.from('sales').select('*, sale_items(*), customers(name)').eq('id', id).maybeSingle()) as Row | null
        return r ? mapSale(r) : null
      },
      async cancel(id) {
        const { error } = await sb.rpc('cancel_sale', { p_sale_id: id })
        if (error) throw error
      },
    },

    inventory: {
      async adjust({ productId, type, quantity, unitCost, note }) {
        const { data, error } = await sb.rpc('adjust_stock', {
          p_product_id: productId,
          p_type: type,
          p_quantity: quantity,
          p_unit_cost: unitCost ?? null,
          p_note: note ?? null,
        })
        if (error) throw error
        return Number(data)
      },
      async movements(storeId, opts = {}) {
        let q = sb.from('inventory_movements').select('*').eq('store_id', storeId)
        if (opts.productId) q = q.eq('product_id', opts.productId)
        if (opts.from) q = q.gte('created_at', opts.from)
        if (opts.to) q = q.lt('created_at', opts.to)
        const rows = check(await q.order('created_at', { ascending: false }).limit(opts.limit ?? 300)) as Row[]
        return rows.map(mapMovement)
      },
    },

    expenses: {
      async list(storeId, range = {}) {
        const rows = await fetchAll((a, b) => {
          let q = sb.from('expenses').select('*').eq('store_id', storeId)
          if (range.from) q = q.gte('expense_date', range.from)
          if (range.to) q = q.lte('expense_date', range.to)
          return q.order('expense_date', { ascending: false }).order('created_at', { ascending: false }).range(a, b)
        })
        return rows.map(mapExpense)
      },
      async create(storeId, input) {
        return mapExpense(check(await sb.from('expenses').insert({ ...input, store_id: storeId }).select().single()) as Row)
      },
      async update(id, input) {
        return mapExpense(check(await sb.from('expenses').update(input).eq('id', id).select().single()) as Row)
      },
      async remove(id) {
        check(await sb.from('expenses').delete().eq('id', id))
      },
    },

    customers: {
      async list(storeId) {
        const rows = check(await sb.from('customers').select('*').eq('store_id', storeId).order('name')) as Row[]
        return withBalances(rows.map(mapCustomer))
      },
      async get(id) {
        const r = check(await sb.from('customers').select('*').eq('id', id).maybeSingle()) as Row | null
        if (!r) return null
        return (await withBalances([mapCustomer(r)]))[0]
      },
      async create(storeId, input) {
        return mapCustomer(check(await sb.from('customers').insert({ ...input, store_id: storeId }).select().single()) as Row)
      },
      async update(id, input) {
        return mapCustomer(check(await sb.from('customers').update(input).eq('id', id).select().single()) as Row)
      },
      async remove(id) {
        check(await sb.from('customers').delete().eq('id', id))
      },
      async debts(customerId) {
        return (check(await sb.from('debts').select('*').eq('customer_id', customerId).order('created_at', { ascending: false })) as Row[]).map(mapDebt)
      },
      async payments(customerId) {
        return (
          check(await sb.from('debt_payments').select('*').eq('customer_id', customerId).order('created_at', { ascending: false })) as Row[]
        ).map(mapPayment)
      },
      async addDebt(storeId, { customerId, amount, note, dueDate }) {
        return mapDebt(
          check(
            await sb.from('debts').insert({ store_id: storeId, customer_id: customerId, amount, note, due_date: dueDate }).select().single(),
          ) as Row,
        )
      },
      async pay({ customerId, requestId, amount, method, note }) {
        const { data, error } = await sb.rpc('record_debt_payment', {
          p_customer_id: customerId,
          p_client_request_id: requestId,
          p_amount: amount,
          p_method: method,
          p_note: note,
        })
        if (error) throw error
        return String(data)
      },
    },
  }
}
