import type { Expense, Product, Sale } from '../types'
import { addDays, addMonths, formatDateShort, formatMonth, monthKey, startOfDay, startOfMonth, startOfWeek, toDateKey } from './date'
import { fromTiyin, toTiyin } from './money'

export const completed = (sales: Sale[]) => sales.filter((s) => s.status === 'completed')

export interface Summary {
  revenue: number
  cogs: number
  grossProfit: number
  expenses: number
  netProfit: number
  salesCount: number
  averageCheck: number
}

/** Revenue counts only completed sales. Gross = revenue − cost of goods sold; net = gross − expenses. */
export function summarize(sales: Sale[], expenses: Expense[] = []): Summary {
  const done = completed(sales)
  const rev = done.reduce((a, s) => a + toTiyin(s.total), 0)
  const cogs = done.reduce((a, s) => a + toTiyin(s.cost_total), 0)
  const exp = expenses.reduce((a, e) => a + toTiyin(e.amount), 0)
  return {
    revenue: fromTiyin(rev),
    cogs: fromTiyin(cogs),
    grossProfit: fromTiyin(rev - cogs),
    expenses: fromTiyin(exp),
    netProfit: fromTiyin(rev - cogs - exp),
    salesCount: done.length,
    averageCheck: done.length ? fromTiyin(Math.round(rev / done.length)) : 0,
  }
}

export type Granularity = 'day' | 'week' | 'month'

export interface SeriesPoint {
  key: string
  label: string
  revenue: number
  profit: number
  expenses: number
  net: number
  count: number
}

/** Build a continuous series of buckets ending at `end` (default now), oldest first. */
export function buildSeries(sales: Sale[], expenses: Expense[], granularity: Granularity, buckets: number, end = new Date()): SeriesPoint[] {
  const starts: Date[] = []
  if (granularity === 'day') {
    const s = startOfDay(end)
    for (let i = buckets - 1; i >= 0; i--) starts.push(addDays(s, -i))
  } else if (granularity === 'week') {
    const s = startOfWeek(end)
    for (let i = buckets - 1; i >= 0; i--) starts.push(addDays(s, -7 * i))
  } else {
    const s = startOfMonth(end)
    for (let i = buckets - 1; i >= 0; i--) starts.push(addMonths(s, -i))
  }
  const keyOf = (d: Date) =>
    granularity === 'day' ? toDateKey(d) : granularity === 'week' ? toDateKey(startOfWeek(d)) : monthKey(d)
  const map = new Map<string, { rev: number; cogs: number; exp: number; count: number }>()
  starts.forEach((d) => map.set(keyOf(d), { rev: 0, cogs: 0, exp: 0, count: 0 }))
  for (const s of completed(sales)) {
    const b = map.get(keyOf(new Date(s.created_at)))
    if (!b) continue
    b.rev += toTiyin(s.total)
    b.cogs += toTiyin(s.cost_total)
    b.count++
  }
  for (const e of expenses) {
    const [y, m, d] = e.expense_date.split('-').map(Number)
    const b = map.get(keyOf(new Date(y, m - 1, d)))
    if (b) b.exp += toTiyin(e.amount)
  }
  return starts.map((d) => {
    const k = keyOf(d)
    const b = map.get(k)!
    const label =
      granularity === 'day' ? formatDateShort(d) : granularity === 'week' ? formatDateShort(d) + ' hafta' : formatMonth(k)
    return {
      key: k,
      label,
      revenue: fromTiyin(b.rev),
      profit: fromTiyin(b.rev - b.cogs),
      expenses: fromTiyin(b.exp),
      net: fromTiyin(b.rev - b.cogs - b.exp),
      count: b.count,
    }
  })
}

export interface TopProduct {
  name: string
  quantity: number
  revenue: number
  profit: number
}

export function topProducts(sales: Sale[], limit = 10): TopProduct[] {
  const map = new Map<string, { q: number; rev: number; cost: number }>()
  for (const s of completed(sales)) {
    for (const i of s.items) {
      const key = i.product_name
      const b = map.get(key) ?? { q: 0, rev: 0, cost: 0 }
      b.q += i.quantity
      b.rev += toTiyin(i.line_total)
      b.cost += Math.round(toTiyin(i.unit_cost) * i.quantity)
      map.set(key, b)
    }
  }
  return [...map.entries()]
    .map(([name, b]) => ({ name, quantity: Math.round(b.q * 1000) / 1000, revenue: fromTiyin(b.rev), profit: fromTiyin(b.rev - b.cost) }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit)
}

export function paymentSplit(sales: Sale[]) {
  const out = { cash: 0, card: 0, debt: 0 }
  for (const s of completed(sales)) out[s.payment_method] += toTiyin(s.total)
  return { cash: fromTiyin(out.cash), card: fromTiyin(out.card), debt: fromTiyin(out.debt) }
}

export const isLowStock = (p: Product) => p.stock_quantity <= p.min_stock

export function expensesByCategory(expenses: Expense[]) {
  const map = new Map<string, number>()
  for (const e of expenses) map.set(e.category, (map.get(e.category) ?? 0) + toTiyin(e.amount))
  return [...map.entries()].map(([category, t]) => ({ category, amount: fromTiyin(t) })).sort((a, b) => b.amount - a.amount)
}
