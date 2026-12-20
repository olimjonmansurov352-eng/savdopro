/**
 * Demo backend: everything lives in memory and is lost on page reload.
 * It mirrors the business rules of the PostgreSQL RPCs (stock never negative,
 * idempotent sales/payments, FIFO debt allocation) so the UI behaves the same.
 */
import type {
  AuthUser, Category, Customer, CustomerWithBalance, Debt, DebtPayment, Expense, InventoryMovement, Product, Sale, SaleItem, Store,
} from '../types'
import { fromTiyin, lineTotal, roundQty, toTiyin } from '../utils/money'
import { newId } from '../utils/id'
import type { Api } from './api'
import { buildDemoData } from './demoSeed'

export interface DemoDb {
  store: Store
  categories: Category[]
  products: Product[]
  sales: Sale[]
  customers: Customer[]
  debts: Debt[]
  payments: (DebtPayment & { request_id: string })[]
  expenses: Expense[]
  movements: InventoryMovement[]
  saleRequests: Map<string, string>
}

const SESSION_KEY = 'savdopro-demo-user'
const clone = <T,>(v: T): T => structuredClone(v)
const now = () => new Date().toISOString()

class DemoError extends Error {
  code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.code = code
  }
}

export function createDemoApi(opts: { latency?: number; seed?: boolean; db?: DemoDb } = {}): Api & { _db: DemoDb } {
  const db: DemoDb = opts.db ?? buildDemoData(opts.seed !== false)
  const latency = opts.latency ?? 120
  const wait = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(clone(v)), latency))
  const listeners = new Set<(u: AuthUser | null) => void>()

  const readSession = (): AuthUser | null => {
    try {
      const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(SESSION_KEY) : null
      return raw ? (JSON.parse(raw) as AuthUser) : null
    } catch {
      return null
    }
  }
  const writeSession = (u: AuthUser | null) => {
    try {
      if (typeof sessionStorage === 'undefined') return
      if (u) sessionStorage.setItem(SESSION_KEY, JSON.stringify(u))
      else sessionStorage.removeItem(SESSION_KEY)
    } catch {
      /* storage unavailable: session lives only in memory */
    }
  }
  let user: AuthUser | null = readSession()
  const setUser = (u: AuthUser | null) => {
    user = u
    writeSession(u)
    listeners.forEach((cb) => cb(u))
  }

  const balanceOf = (customerId: string): CustomerWithBalance | null => {
    const c = db.customers.find((x) => x.id === customerId)
    if (!c) return null
    const total_debt = fromTiyin(db.debts.filter((d) => d.customer_id === customerId).reduce((a, d) => a + toTiyin(d.amount), 0))
    const total_paid = fromTiyin(db.payments.filter((p) => p.customer_id === customerId).reduce((a, p) => a + toTiyin(p.amount), 0))
    return { ...c, total_debt, total_paid, balance: fromTiyin(toTiyin(total_debt) - toTiyin(total_paid)) }
  }

  const product = (id: string) => {
    const p = db.products.find((x) => x.id === id)
    if (!p) throw new DemoError('Mahsulot topilmadi')
    return p
  }

  const log = (p: Product, type: InventoryMovement['type'], quantity: number, note: string | null, unitCost: number | null = p.purchase_price) =>
    db.movements.unshift({
      id: newId(), product_id: p.id, product_name: p.name, type, quantity, stock_after: p.stock_quantity, unit_cost: unitCost, note, created_at: now(),
    })

  const checkBarcode = (barcode: string | null, exceptId?: string) => {
    if (barcode && db.products.some((p) => p.is_active && p.barcode === barcode && p.id !== exceptId)) {
      throw new DemoError('Bunday yozuv allaqachon mavjud (masalan, shtrix-kod takrorlangan)', '23505')
    }
  }

  return {
    mode: 'demo',
    _db: db,

    auth: {
      async getUser() {
        return wait(user)
      },
      async signIn(email, password) {
        if (!email.trim()) throw new DemoError('Email kiriting')
        if (password.length < 6) throw new DemoError("Parol kamida 6 belgidan iborat bo'lishi kerak")
        const u = { id: 'demo-user', email: email.trim(), fullName: 'Demo foydalanuvchi' }
        setUser(u)
        return wait(u)
      },
      async signUp({ email, password, fullName, storeName }) {
        if (password.length < 6) throw new DemoError("Parol kamida 6 belgidan iborat bo'lishi kerak")
        if (storeName.trim()) db.store.name = storeName.trim()
        const u = { id: 'demo-user', email: email.trim(), fullName }
        setUser(u)
        return wait({ user: u, needsConfirmation: false })
      },
      async signOut() {
        setUser(null)
        await wait(null)
      },
      onChange(cb) {
        listeners.add(cb)
        return () => listeners.delete(cb)
      },
    },

    stores: {
      async current() {
        return wait(user ? db.store : null)
      },
      async update(_id, patch) {
        db.store.name = patch.name.trim() || db.store.name
        db.store.address = patch.address
        await wait(null)
      },
    },

    categories: {
      async list() {
        return wait([...db.categories].sort((a, b) => a.name.localeCompare(b.name)))
      },
      async create(storeId, name) {
        const n = name.trim()
        if (!n) throw new DemoError('Nom kiriting')
        if (db.categories.some((c) => c.name.toLowerCase() === n.toLowerCase())) throw new DemoError('Bu toifa allaqachon mavjud', '23505')
        const c = { id: newId(), store_id: storeId, name: n }
        db.categories.push(c)
        return wait(c)
      },
      async remove(id) {
        db.categories = db.categories.filter((c) => c.id !== id)
        db.products.forEach((p) => {
          if (p.category_id === id) p.category_id = null
        })
        await wait(null)
      },
    },

    products: {
      async list() {
        return wait(db.products.filter((p) => p.is_active).sort((a, b) => a.name.localeCompare(b.name)))
      },
      async create(storeId, input) {
        if (!input.name.trim()) throw new DemoError('Nom kiriting')
        if (input.purchase_price < 0 || input.selling_price < 0 || (input.stock_quantity ?? 0) < 0) throw new DemoError("Qiymat noto'g'ri", '23514')
        checkBarcode(input.barcode || null)
        const p: Product = {
          id: newId(), store_id: storeId, is_active: true, created_at: now(), ...input,
          barcode: input.barcode || null, stock_quantity: roundQty(input.stock_quantity ?? 0),
        }
        db.products.push(p)
        if (p.stock_quantity > 0) log(p, 'in', p.stock_quantity, "Boshlang'ich qoldiq")
        return wait(p)
      },
      async update(id, input) {
        const p = product(id)
        checkBarcode(input.barcode || null, id)
        const { stock_quantity: _ignored, ...rest } = input
        void _ignored
        Object.assign(p, rest, { barcode: rest.barcode || null })
        return wait(p)
      },
      async remove(id) {
        const p = product(id)
        const used = db.sales.some((s) => s.items.some((i) => i.product_id === id))
        if (used) {
          p.is_active = false
          p.barcode = null
        } else db.products = db.products.filter((x) => x.id !== id)
        await wait(null)
      },
    },

    sales: {
      async complete(input) {
        const existing = db.saleRequests.get(input.requestId)
        if (existing) return wait(existing)
        if (!input.items.length) throw new DemoError("Savat bo'sh")
        if (!['cash', 'card', 'debt'].includes(input.paymentMethod)) throw new DemoError("Noto'g'ri to'lov turi")
        if (input.paymentMethod === 'debt' && !db.customers.some((c) => c.id === input.customerId)) {
          throw new DemoError('Nasiya uchun mijozni tanlang')
        }
        // Merge duplicate lines, validate everything before changing anything (atomic).
        const lines = new Map<string, number>()
        for (const i of input.items) lines.set(i.product_id, roundQty((lines.get(i.product_id) ?? 0) + i.quantity))
        let sub = 0
        let cost = 0
        for (const [pid, qty] of lines) {
          if (!(qty > 0)) throw new DemoError("Miqdor musbat bo'lishi kerak")
          const p = product(pid)
          if (p.stock_quantity < qty) throw new DemoError(`Omborda yetarli emas: ${p.name} (qoldiq ${p.stock_quantity})`)
          sub += toTiyin(lineTotal(p.selling_price, qty))
          cost += toTiyin(lineTotal(p.purchase_price, qty))
        }
        const discount = toTiyin(input.discount || 0)
        if (discount < 0) throw new DemoError("Chegirma manfiy bo'lishi mumkin emas")
        if (discount > sub) throw new DemoError('Chegirma jami summadan katta')

        const saleId = newId()
        const items: SaleItem[] = []
        for (const [pid, qty] of lines) {
          const p = product(pid)
          p.stock_quantity = roundQty(p.stock_quantity - qty)
          items.push({
            id: newId(), sale_id: saleId, product_id: p.id, product_name: p.name, quantity: qty,
            unit_price: p.selling_price, unit_cost: p.purchase_price, line_total: lineTotal(p.selling_price, qty),
          })
          log(p, 'sale', qty, null)
        }
        const customer = db.customers.find((c) => c.id === input.customerId)
        const sale: Sale = {
          id: saleId, store_id: input.storeId, customer_id: input.customerId ?? null, customer_name: customer?.name ?? null,
          status: 'completed', payment_method: input.paymentMethod, subtotal: fromTiyin(sub), discount: fromTiyin(discount),
          total: fromTiyin(sub - discount), cost_total: fromTiyin(cost), paid_amount: input.paidAmount ?? null, note: input.note ?? null,
          created_at: now(), items,
        }
        db.sales.unshift(sale)
        db.saleRequests.set(input.requestId, saleId)
        if (input.paymentMethod === 'debt' && sale.total > 0) {
          db.debts.unshift({
            id: newId(), customer_id: input.customerId!, sale_id: saleId, amount: sale.total, paid_amount: 0, due_date: null, note: 'Nasiya savdo', created_at: now(),
          })
        }
        return wait(saleId)
      },
      async list(_storeId, range = {}) {
        let list = db.sales
        if (range.from) list = list.filter((s) => s.created_at >= range.from!)
        if (range.to) list = list.filter((s) => s.created_at < range.to!)
        list = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at))
        return wait(range.limit ? list.slice(0, range.limit) : list)
      },
      async get(id) {
        return wait(db.sales.find((s) => s.id === id) ?? null)
      },
      async cancel(id) {
        const sale = db.sales.find((s) => s.id === id)
        if (!sale) throw new DemoError('Sotuv topilmadi')
        if (sale.status === 'cancelled') return wait(undefined)
        const debt = db.debts.find((d) => d.sale_id === id)
        if (debt && debt.paid_amount > 0) throw new DemoError("Bu nasiya bo'yicha to'lov qilingan, bekor qilib bo'lmaydi")
        for (const i of sale.items) {
          const p = db.products.find((x) => x.id === i.product_id)
          if (p) {
            p.stock_quantity = roundQty(p.stock_quantity + i.quantity)
            log(p, 'return', i.quantity, 'Sotuv bekor qilindi', null)
          }
        }
        db.debts = db.debts.filter((d) => d.sale_id !== id)
        sale.status = 'cancelled'
        await wait(null)
      },
    },

    inventory: {
      async adjust({ productId, type, quantity, unitCost, note }) {
        const p = product(productId)
        const q = roundQty(quantity)
        if (!(q > 0)) throw new DemoError("Miqdor musbat bo'lishi kerak")
        if (type === 'out' && p.stock_quantity < q) throw new DemoError(`Omborda yetarli emas: ${p.name} (qoldiq ${p.stock_quantity})`)
        p.stock_quantity = roundQty(type === 'in' ? p.stock_quantity + q : p.stock_quantity - q)
        if (type === 'in' && unitCost != null && unitCost >= 0) p.purchase_price = unitCost
        log(p, type, q, note ?? null, unitCost ?? p.purchase_price)
        return wait(p.stock_quantity)
      },
      async movements(_storeId, opts = {}) {
        let list = db.movements
        if (opts.productId) list = list.filter((m) => m.product_id === opts.productId)
        if (opts.from) list = list.filter((m) => m.created_at >= opts.from!)
        if (opts.to) list = list.filter((m) => m.created_at < opts.to!)
        return wait(list.slice(0, opts.limit ?? 300))
      },
    },

    expenses: {
      async list(_storeId, range = {}) {
        let list = db.expenses
        if (range.from) list = list.filter((e) => e.expense_date >= range.from!)
        if (range.to) list = list.filter((e) => e.expense_date <= range.to!)
        return wait([...list].sort((a, b) => b.expense_date.localeCompare(a.expense_date) || b.created_at.localeCompare(a.created_at)))
      },
      async create(storeId, input) {
        if (!(input.amount > 0)) throw new DemoError("Summa musbat bo'lishi kerak")
        const e: Expense = { id: newId(), store_id: storeId, created_at: now(), ...input }
        db.expenses.unshift(e)
        return wait(e)
      },
      async update(id, input) {
        const e = db.expenses.find((x) => x.id === id)
        if (!e) throw new DemoError('Xarajat topilmadi')
        if (!(input.amount > 0)) throw new DemoError("Summa musbat bo'lishi kerak")
        Object.assign(e, input)
        return wait(e)
      },
      async remove(id) {
        db.expenses = db.expenses.filter((e) => e.id !== id)
        await wait(null)
      },
    },

    customers: {
      async list() {
        return wait(db.customers.map((c) => balanceOf(c.id)!).sort((a, b) => a.name.localeCompare(b.name)))
      },
      async get(id) {
        return wait(balanceOf(id))
      },
      async create(storeId, input) {
        if (!input.name.trim()) throw new DemoError('Ism kiriting')
        const c: Customer = { id: newId(), store_id: storeId, created_at: now(), ...input }
        db.customers.push(c)
        return wait(c)
      },
      async update(id, input) {
        const c = db.customers.find((x) => x.id === id)
        if (!c) throw new DemoError('Mijoz topilmadi')
        Object.assign(c, input)
        return wait(c)
      },
      async remove(id) {
        db.customers = db.customers.filter((c) => c.id !== id)
        db.debts = db.debts.filter((d) => d.customer_id !== id)
        db.payments = db.payments.filter((p) => p.customer_id !== id)
        await wait(null)
      },
      async debts(customerId) {
        return wait(db.debts.filter((d) => d.customer_id === customerId))
      },
      async payments(customerId) {
        return wait(db.payments.filter((p) => p.customer_id === customerId))
      },
      async addDebt(_storeId, { customerId, amount, note, dueDate }) {
        if (!(amount > 0)) throw new DemoError("Summa musbat bo'lishi kerak")
        const d: Debt = { id: newId(), customer_id: customerId, sale_id: null, amount, paid_amount: 0, due_date: dueDate, note, created_at: now() }
        db.debts.unshift(d)
        return wait(d)
      },
      async pay({ customerId, requestId, amount, method, note }) {
        const dup = db.payments.find((p) => p.request_id === requestId)
        if (dup) return wait(dup.id)
        const b = balanceOf(customerId)
        if (!b) throw new DemoError('Mijoz topilmadi')
        let left = toTiyin(amount)
        if (left <= 0) throw new DemoError("Summa musbat bo'lishi kerak")
        if (left > toTiyin(b.balance)) throw new DemoError(`To'lov qarzdan katta (qarz: ${b.balance})`)
        const id = newId()
        db.payments.unshift({ id, request_id: requestId, customer_id: customerId, amount: fromTiyin(left), method, note, created_at: now() })
        const open = db.debts
          .filter((d) => d.customer_id === customerId && d.paid_amount < d.amount)
          .sort((a, b2) => a.created_at.localeCompare(b2.created_at))
        for (const d of open) {
          if (left <= 0) break
          const apply = Math.min(left, toTiyin(d.amount) - toTiyin(d.paid_amount))
          d.paid_amount = fromTiyin(toTiyin(d.paid_amount) + apply)
          left -= apply
        }
        return wait(id)
      },
    },
  }
}
