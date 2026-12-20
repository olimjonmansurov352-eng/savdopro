import { beforeEach, describe, expect, it } from 'vitest'
import { createDemoApi } from './demoApi'

describe('demo backend business rules', () => {
  let api: ReturnType<typeof createDemoApi>
  const storeId = 'demo-store'
  beforeEach(() => {
    api = createDemoApi({ latency: 0, seed: false })
  })

  const product = (stock: number) =>
    api.products.create(storeId, { name: 'Non', category_id: null, barcode: '111', unit: 'dona', purchase_price: 3500, selling_price: 5000, min_stock: 2, stock_quantity: stock })

  it('decreases stock, writes the ledger and computes totals server-side', async () => {
    const p = await product(10)
    const id = await api.sales.complete({ storeId, requestId: 'r1', items: [{ product_id: p.id, quantity: 3 }], paymentMethod: 'cash', discount: 1000 })
    const sale = await api.sales.get(id)
    expect(sale?.total).toBe(14000)
    expect(sale?.cost_total).toBe(10500)
    expect((await api.products.list(storeId))[0].stock_quantity).toBe(7)
    const moves = await api.inventory.movements(storeId)
    expect(moves.map((m) => m.type)).toEqual(['sale', 'in'])
  })

  it('is idempotent on the request id', async () => {
    const p = await product(10)
    const input = { storeId, requestId: 'same', items: [{ product_id: p.id, quantity: 2 }], paymentMethod: 'cash' as const, discount: 0 }
    const [a, b] = await Promise.all([api.sales.complete(input), api.sales.complete(input)])
    expect(a).toBe(b)
    expect((await api.sales.list(storeId)).length).toBe(1)
    expect((await api.products.list(storeId))[0].stock_quantity).toBe(8)
  })

  it('never lets stock go negative', async () => {
    const p = await product(2)
    await expect(api.sales.complete({ storeId, requestId: 'x', items: [{ product_id: p.id, quantity: 3 }], paymentMethod: 'card', discount: 0 })).rejects.toThrow(/yetarli emas/)
    await expect(api.inventory.adjust({ productId: p.id, type: 'out', quantity: 5 })).rejects.toThrow(/yetarli emas/)
    expect((await api.products.list(storeId))[0].stock_quantity).toBe(2)
    expect(await api.sales.list(storeId)).toHaveLength(0)
  })

  it('records debt sales and allocates partial payments FIFO', async () => {
    const p = await product(10)
    const c = await api.customers.create(storeId, { name: 'Dilshod', phone: null, note: null })
    await expect(api.sales.complete({ storeId, requestId: 'd0', items: [{ product_id: p.id, quantity: 1 }], paymentMethod: 'debt', discount: 0 })).rejects.toThrow(/mijoz/)
    await api.sales.complete({ storeId, requestId: 'd1', items: [{ product_id: p.id, quantity: 2 }], paymentMethod: 'debt', discount: 0, customerId: c.id })
    await api.customers.addDebt(storeId, { customerId: c.id, amount: 5000, note: null, dueDate: null })
    expect((await api.customers.get(c.id))?.balance).toBe(15000)

    await api.customers.pay({ customerId: c.id, requestId: 'p1', amount: 12000, method: 'cash', note: null })
    await api.customers.pay({ customerId: c.id, requestId: 'p1', amount: 12000, method: 'cash', note: null }) // duplicate
    expect((await api.customers.get(c.id))?.balance).toBe(3000)
    const debts = await api.customers.debts(c.id)
    expect(debts.find((d) => d.sale_id)?.paid_amount).toBe(10000)
    await expect(api.customers.pay({ customerId: c.id, requestId: 'p2', amount: 5000, method: 'cash', note: null })).rejects.toThrow(/qarzdan katta/)
  })

  it('cancelling a sale restores stock and removes its unpaid debt', async () => {
    const p = await product(5)
    const c = await api.customers.create(storeId, { name: 'Malika', phone: null, note: null })
    const id = await api.sales.complete({ storeId, requestId: 'c1', items: [{ product_id: p.id, quantity: 2 }], paymentMethod: 'debt', discount: 0, customerId: c.id })
    await api.sales.cancel(id)
    expect((await api.products.list(storeId))[0].stock_quantity).toBe(5)
    expect((await api.customers.get(c.id))?.balance).toBe(0)
    expect((await api.sales.get(id))?.status).toBe('cancelled')
  })

  it('rejects duplicate barcodes', async () => {
    await product(1)
    await expect(product(1)).rejects.toThrow(/shtrix-kod/)
  })

  it('seeds realistic demo data', () => {
    const seeded = createDemoApi({ latency: 0 })
    expect(seeded._db.products.length).toBeGreaterThan(10)
    expect(seeded._db.sales.length).toBeGreaterThan(100)
    expect(seeded._db.sales.every((s) => s.total === s.subtotal - s.discount || Math.abs(s.total - (s.subtotal - s.discount)) < 0.001)).toBe(true)
  })
})
