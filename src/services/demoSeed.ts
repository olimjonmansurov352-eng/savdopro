import type { Category, Customer, Expense, Sale, SaleItem, Store } from '../types'
import { addDays, startOfDay, toDateKey } from '../utils/date'
import { fromTiyin, lineTotal, toTiyin } from '../utils/money'
import { newId } from '../utils/id'
import type { DemoDb } from './demoApi'

/** Deterministic pseudo-random generator so demo charts look the same each load. */
function rng(seed: number) {
  let t = seed
  return () => {
    t = (t + 0x6d2b79f5) | 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

const STORE_ID = 'demo-store'

export function buildDemoData(withSamples = true): DemoDb {
  const store: Store = { id: STORE_ID, name: "Barakali do'kon (demo)", currency: 'UZS', address: 'Toshkent sh., Chilonzor', role: 'owner' }
  const catNames = ['Oziq-ovqat', 'Ichimliklar', 'Sut mahsulotlari', 'Maishiy kimyo', 'Shirinliklar']
  const categories: Category[] = catNames.map((name) => ({ id: newId(), store_id: STORE_ID, name }))
  const db: DemoDb = {
    store, categories, products: [], sales: [], customers: [], debts: [], payments: [], expenses: [], movements: [], saleRequests: new Map(),
  }
  if (!withSamples) return db

  const cat = (n: string) => categories.find((c) => c.name === n)!.id
  const created = addDays(new Date(), -40).toISOString()
  const rows: [string, string, string, string, number, number, number, number][] = [
    ['Coca-Cola 1,5 l', 'Ichimliklar', '4780000000011', 'dona', 10500, 14000, 48, 10],
    ['Suv "Hydrolife" 1 l', 'Ichimliklar', '4780000000028', 'dona', 2500, 4000, 60, 12],
    ["Ko'k choy 100 g", 'Ichimliklar', '4780000000035', 'paket', 6500, 9000, 25, 5],
    ['Non (patir)', 'Oziq-ovqat', '4780000000042', 'dona', 3500, 5000, 30, 10],
    ['Guruch (lazer)', 'Oziq-ovqat', '4780000000059', 'kg', 18000, 22000, 40, 10],
    ['Shakar', 'Oziq-ovqat', '4780000000066', 'kg', 11000, 13000, 4, 8],
    ["Paxta yog'i 1 l", 'Oziq-ovqat', '4780000000073', 'litr', 20000, 24000, 3, 5],
    ['Makaron 400 g', 'Oziq-ovqat', '4780000000080', 'paket', 6000, 8000, 35, 8],
    ['Sut 1 l', 'Sut mahsulotlari', '4780000000097', 'dona', 9500, 12000, 20, 6],
    ['Qatiq 0,5 l', 'Sut mahsulotlari', '4780000000103', 'dona', 6000, 8000, 15, 5],
    ['Tuxum', 'Oziq-ovqat', '4780000000110', 'dona', 1250, 1600, 120, 30],
    ['Kir yuvish kukuni 1 kg', 'Maishiy kimyo', '4780000000127', 'paket', 24000, 30000, 12, 4],
    ['Sovun', 'Maishiy kimyo', '4780000000134', 'dona', 4000, 6000, 22, 6],
    ['Shokolad "Alpen Gold"', 'Shirinliklar', '4780000000141', 'dona', 9000, 12000, 0, 6],
  ]
  db.products = rows.map(([name, c, barcode, unit, buy, sell, stock, min]) => ({
    id: newId(), store_id: STORE_ID, category_id: cat(c), name, barcode, unit, purchase_price: buy, selling_price: sell,
    stock_quantity: stock, min_stock: min, is_active: true, created_at: created,
  }))
  db.products.forEach((p) =>
    db.movements.push({
      id: newId(), product_id: p.id, product_name: p.name, type: 'in', quantity: p.stock_quantity + 20, stock_after: p.stock_quantity + 20,
      unit_cost: p.purchase_price, note: "Boshlang'ich qoldiq", created_at: created,
    }),
  )

  const customers: Customer[] = [
    ['Dilshod aka', '+998 90 123 45 67'],
    ['Malika opa', '+998 93 555 12 34'],
    ['Jasur', '+998 97 700 00 11'],
    ['Nodira', null],
  ].map(([name, phone]) => ({ id: newId(), store_id: STORE_ID, name: name!, phone, note: null, created_at: created }))
  db.customers = customers

  // ~4 months of history. Historical sales do not change current stock.
  const rand = rng(42)
  const today = startOfDay()
  const nowMs = Date.now()
  for (let day = 120; day >= 0; day--) {
    const base = addDays(today, -day)
    const weekend = base.getDay() === 6 || base.getDay() === 0
    const count = 28 + Math.floor(rand() * 16) + (weekend ? 10 : 0)
    for (let i = 0; i < count; i++) {
      let at = new Date(base.getTime() + (8 + rand() * 13) * 3600_000)
      if (day === 0) {
        // Today: spread sales over the hours that have already passed (at most 10 h back).
        const window = Math.min(nowMs - base.getTime(), 10 * 3600_000)
        if (i > count * 0.45) continue
        at = new Date(nowMs - rand() * window)
      }
      const r = rand()
      const method: Sale['payment_method'] = r < 0.58 ? 'cash' : r < 0.9 ? 'card' : 'debt'
      const customer = method === 'debt' ? customers[Math.floor(rand() * customers.length)] : null
      const saleId = newId()
      const items: SaleItem[] = []
      const picks = 1 + Math.floor(rand() * 4)
      for (let k = 0; k < picks; k++) {
        const p = db.products[Math.floor(rand() * db.products.length)]
        if (items.some((x) => x.product_id === p.id)) continue
        const qty = p.unit === 'kg' ? [0.5, 1, 2, 3, 5][Math.floor(rand() * 5)] : 1 + Math.floor(rand() * 4)
        items.push({
          id: newId(), sale_id: saleId, product_id: p.id, product_name: p.name, quantity: qty, unit_price: p.selling_price,
          unit_cost: p.purchase_price, line_total: lineTotal(p.selling_price, qty),
        })
      }
      const sub = items.reduce((a, x) => a + toTiyin(x.line_total), 0)
      const cost = items.reduce((a, x) => a + toTiyin(lineTotal(x.unit_cost, x.quantity)), 0)
      const discount = rand() < 0.12 ? Math.min(sub, 100000) : 0
      db.sales.push({
        id: saleId, store_id: STORE_ID, customer_id: customer?.id ?? null, customer_name: customer?.name ?? null,
        status: rand() < 0.02 ? 'cancelled' : 'completed', payment_method: method, subtotal: fromTiyin(sub), discount: fromTiyin(discount),
        total: fromTiyin(sub - discount), cost_total: fromTiyin(cost), paid_amount: null, note: null, created_at: at.toISOString(), items,
      })
      if (customer) {
        db.debts.push({
          id: newId(), customer_id: customer.id, sale_id: saleId, amount: fromTiyin(sub - discount), paid_amount: 0, due_date: null,
          note: 'Nasiya savdo', created_at: at.toISOString(),
        })
      }
    }
  }
  db.sales.sort((a, b) => b.created_at.localeCompare(a.created_at))
  db.debts = db.debts.filter((d) => db.sales.find((s) => s.id === d.sale_id)?.status === 'completed')

  // Some partial payments, allocated FIFO.
  customers.forEach((c, idx) => {
    const open = db.debts.filter((d) => d.customer_id === c.id).sort((a, b) => a.created_at.localeCompare(b.created_at))
    const owed = open.reduce((a, d) => a + toTiyin(d.amount), 0)
    let left = Math.floor((owed * [0.9, 0.75, 0.6, 0.95][idx]) / 100000) * 100000
    if (left <= 0) return
    db.payments.push({
      id: newId(), request_id: newId(), customer_id: c.id, amount: fromTiyin(left), method: 'cash', note: "Qisman to'lov",
      created_at: addDays(today, -3).toISOString(),
    })
    for (const d of open) {
      if (left <= 0) break
      const apply = Math.min(left, toTiyin(d.amount))
      d.paid_amount = fromTiyin(apply)
      left -= apply
    }
  })

  // Recurring monthly costs for every month of history, plus a few one-offs.
  const exp: [string, number, string, Date][] = []
  for (let k = 0; k <= 4; k++) {
    const m = new Date(today.getFullYear(), today.getMonth() - k, 1)
    exp.push(['Ijara', 3000000, "Do'kon ijarasi", m])
    exp.push(['Kommunal', 380000 + k * 15000, 'Elektr energiyasi', addDays(m, 9)])
    exp.push(['Ish haqi', 2500000, 'Sotuvchi maoshi', addDays(m, 24)])
    exp.push(['Transport', 150000, 'Tovar olib kelish', addDays(m, 14)])
  }
  exp.push(['Reklama', 200000, 'Instagram reklama', addDays(today, -12)], ['Boshqa', 60000, 'Paketlar', today])
  db.expenses = exp
    .filter(([, , , d]) => d <= today)
    .map(([category, amount, description, d]): Expense => ({
      id: newId(), store_id: STORE_ID, category, amount, description, expense_date: toDateKey(d), created_at: d.toISOString(),
    }))
    .sort((a, b) => b.expense_date.localeCompare(a.expense_date))
  return db
}
