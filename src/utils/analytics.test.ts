import { describe, expect, it } from 'vitest'
import type { Expense, Sale } from '../types'
import { buildSeries, paymentSplit, summarize, topProducts } from './analytics'

const sale = (over: Partial<Sale>): Sale => ({
  id: Math.random().toString(), store_id: 's', customer_id: null, status: 'completed', payment_method: 'cash', subtotal: 0, discount: 0,
  total: 0, cost_total: 0, paid_amount: null, note: null, created_at: new Date().toISOString(), items: [], ...over,
})
const expense = (amount: number, date: string): Expense => ({ id: date + amount, store_id: 's', category: 'Ijara', amount, description: null, expense_date: date, created_at: '' })

describe('analytics', () => {
  const today = new Date()
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const sales = [
    sale({ total: 100000, cost_total: 70000, items: [{ id: '1', sale_id: 'a', product_id: 'p', product_name: 'Non', quantity: 20, unit_price: 5000, unit_cost: 3500, line_total: 100000 }] }),
    sale({ total: 50000.5, cost_total: 30000.25, payment_method: 'card' }),
    sale({ total: 999999, cost_total: 1, status: 'cancelled' }),
  ]

  it('counts only completed sales and subtracts COGS and expenses', () => {
    const s = summarize(sales, [expense(20000, key)])
    expect(s.revenue).toBe(150000.5)
    expect(s.cogs).toBe(100000.25)
    expect(s.grossProfit).toBe(50000.25)
    expect(s.netProfit).toBe(30000.25)
    expect(s.salesCount).toBe(2)
  })

  it('builds continuous daily buckets', () => {
    const series = buildSeries(sales, [expense(20000, key)], 'day', 7)
    expect(series).toHaveLength(7)
    expect(series[6].revenue).toBe(150000.5)
    expect(series[6].expenses).toBe(20000)
    expect(series[0].revenue).toBe(0)
  })

  it('ranks products and splits payments', () => {
    expect(topProducts(sales)[0]).toMatchObject({ name: 'Non', quantity: 20, revenue: 100000, profit: 30000 })
    expect(paymentSplit(sales)).toEqual({ cash: 100000, card: 50000.5, debt: 0 })
  })
})
