import { Banknote, CreditCard, HandCoins, Minus, PackageSearch, Plus, Printer, ScanBarcode, Search, ShoppingCart, Trash2, UserPlus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Field, Input, Select } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { ErrorState, Spinner } from '../components/ui/States'
import { useAsync } from '../hooks/useAsync'
import { useStore } from '../hooks/useAuth'
import { useToast } from '../hooks/ToastContext'
import { api } from '../services'
import type { CartLine, PaymentMethod, Product, Sale } from '../types'
import { cn } from '../utils/cn'
import { formatDateTime } from '../utils/date'
import { errorMessage } from '../utils/errors'
import { newId } from '../utils/id'
import { PAYMENT_LABELS } from '../utils/labels'
import { formatQty, formatUZS, fromTiyin, lineTotal, parseMoney, parseQty, roundQty, toTiyin } from '../utils/money'

const PAY_OPTIONS: { value: PaymentMethod; label: string; icon: typeof Banknote }[] = [
  { value: 'cash', label: 'Naqd', icon: Banknote },
  { value: 'card', label: 'Karta', icon: CreditCard },
  { value: 'debt', label: 'Nasiya', icon: HandCoins },
]

export function PosPage() {
  const store = useStore()
  const toast = useToast()
  const { data, loading, error, reload, setData } = useAsync(async () => {
    const [products, categories, customers] = await Promise.all([api.products.list(store.id), api.categories.list(store.id), api.customers.list(store.id)])
    return { products, categories, customers }
  }, [store.id])

  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])
  const [discount, setDiscount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [received, setReceived] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [receipt, setReceipt] = useState<Sale | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [newCustomer, setNewCustomer] = useState<{ name: string; phone: string } | null>(null)
  // One idempotency key per checkout attempt; a retry after a network error reuses it.
  const requestId = useRef(newId())
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    searchRef.current?.focus()
  }, [])

  const products = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (data?.products ?? []).filter(
      (p) => (!cat || p.category_id === cat) && (!needle || p.name.toLowerCase().includes(needle) || (p.barcode ?? '').includes(needle)),
    )
  }, [data, q, cat])

  const subtotalT = cart.reduce((a, l) => a + toTiyin(lineTotal(l.unit_price, l.quantity)), 0)
  const discountT = Math.min(toTiyin(parseMoney(discount)), subtotalT)
  const totalT = subtotalT - discountT
  const receivedT = toTiyin(parseMoney(received))
  const itemsCount = cart.reduce((a, l) => a + l.quantity, 0)

  const addProduct = (p: Product, qty = 1) => {
    setCart((c) => {
      const line = c.find((l) => l.product_id === p.id)
      const inCart = line?.quantity ?? 0
      if (roundQty(inCart + qty) > p.stock_quantity) {
        toast.error(p.stock_quantity <= 0 ? `${p.name} omborda qolmagan` : `${p.name}: omborda faqat ${formatQty(p.stock_quantity)} ${p.unit}`)
        return c
      }
      if (line) return c.map((l) => (l.product_id === p.id ? { ...l, quantity: roundQty(l.quantity + qty) } : l))
      return [...c, { product_id: p.id, name: p.name, unit: p.unit, unit_price: p.selling_price, quantity: qty, available: p.stock_quantity }]
    })
  }

  const setQty = (id: string, qty: number) => {
    setCart((c) =>
      c.flatMap((l) => {
        if (l.product_id !== id) return [l]
        const q2 = roundQty(qty)
        if (q2 <= 0) return []
        if (q2 > l.available) {
          toast.error(`Omborda faqat ${formatQty(l.available)} ${l.unit}`)
          return [{ ...l, quantity: l.available }]
        }
        return [{ ...l, quantity: q2 }]
      }),
    )
  }

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const needle = q.trim().toLowerCase()
    if (!needle || !data) return
    const byCode = data.products.find((p) => p.barcode && p.barcode.toLowerCase() === needle)
    const hit = byCode ?? (products.length === 1 ? products[0] : undefined)
    if (hit) {
      addProduct(hit)
      setQ('')
    } else if (!products.length) toast.error(`Topilmadi: ${q}`)
  }

  const resetCheckout = () => {
    setCart([])
    setDiscount('')
    setReceived('')
    setCustomerId('')
    setMethod('cash')
    requestId.current = newId()
  }

  const checkout = async () => {
    if (!cart.length || submitting) return
    if (method === 'debt' && !customerId) return toast.error('Nasiya uchun mijozni tanlang')
    if (method === 'cash' && receivedT > 0 && receivedT < totalT) return toast.error("Berilgan pul yetarli emas")
    setSubmitting(true)
    try {
      const saleId = await api.sales.complete({
        storeId: store.id,
        requestId: requestId.current,
        items: cart.map((l) => ({ product_id: l.product_id, quantity: l.quantity })),
        paymentMethod: method,
        discount: fromTiyin(discountT),
        customerId: method === 'debt' ? customerId : null,
        paidAmount: method === 'cash' && receivedT > 0 ? fromTiyin(receivedT) : null,
      })
      const sale = await api.sales.get(saleId)
      setReceipt(sale)
      resetCheckout()
      setCartOpen(false)
      toast.success('Sotuv muvaffaqiyatli yakunlandi')
      // Refresh stock levels from the server.
      const [products, customers] = await Promise.all([api.products.list(store.id), api.customers.list(store.id)])
      setData((d) => (d ? { ...d, products, customers } : d))
    } catch (e) {
      toast.error(errorMessage(e))
      // Stock may have changed elsewhere: refresh availability.
      api.products.list(store.id).then((products) => setData((d) => (d ? { ...d, products } : d))).catch(() => {})
    } finally {
      setSubmitting(false)
    }
  }

  const createCustomer = async () => {
    if (!newCustomer?.name.trim()) return
    try {
      const c = await api.customers.create(store.id, { name: newCustomer.name.trim(), phone: newCustomer.phone.trim() || null, note: null })
      setData((d) => (d ? { ...d, customers: [...d.customers, { ...c, total_debt: 0, total_paid: 0, balance: 0 }] } : d))
      setCustomerId(c.id)
      setNewCustomer(null)
      toast.success("Mijoz qo'shildi")
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  if (error) return <ErrorState message={error} onRetry={reload} />

  const cartPanel = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <ShoppingCart className="size-5 text-brand-600" /> Savat
          {cart.length > 0 && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-700">{formatQty(itemsCount)}</span>}
        </h2>
        <div className="flex items-center gap-1">
          {cart.length > 0 && (
            <button onClick={() => setCart([])} className="rounded-lg px-2 py-1 text-sm font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-600">
              Tozalash
            </button>
          )}
          <button onClick={() => setCartOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden" aria-label="Yopish">
            <X className="size-5" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5">
        {cart.length === 0 ? (
          <div className="flex h-full min-h-48 flex-col items-center justify-center gap-2 py-10 text-center text-sm text-slate-500">
            <ScanBarcode className="size-10 text-slate-300" />
            Mahsulotni bosing yoki shtrix-kodni skanerlang
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {cart.map((l) => (
              <li key={l.product_id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm leading-snug font-medium text-slate-900">{l.name}</p>
                  <p className="num shrink-0 text-sm font-semibold">{formatUZS(lineTotal(l.unit_price, l.quantity))}</p>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center rounded-lg ring-1 ring-slate-200">
                    <button onClick={() => setQty(l.product_id, l.quantity - 1)} className="grid size-8 place-items-center rounded-l-lg text-slate-600 hover:bg-slate-100" aria-label="Kamaytirish"><Minus className="size-3.5" /></button>
<QtyInput value={l.quantity} onCommit={(v) => setQty(l.product_id, v)} />
                    <button onClick={() => setQty(l.product_id, l.quantity + 1)} className="grid size-8 place-items-center rounded-r-lg text-slate-600 hover:bg-slate-100" aria-label="Ko'paytirish"><Plus className="size-3.5" /></button>
                  </div>
                  <span className="num text-xs text-slate-500">× {formatUZS(l.unit_price)}</span>
                  <button onClick={() => setQty(l.product_id, 0)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Olib tashlash"><Trash2 className="size-4" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-3 border-t border-slate-100 bg-slate-50/70 px-5 py-4">
        <div className="flex justify-between text-sm text-slate-500">
          <span>Oraliq jami</span>
          <span className="num">{formatUZS(fromTiyin(subtotalT))}</span>
        </div>
        <div className="flex items-center justify-between gap-3 text-sm text-slate-500">
          <label htmlFor="pos-discount">Chegirma</label>
          <Input id="pos-discount" value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" placeholder="0" className="num h-9 w-36 text-right" />
        </div>
        <div className="flex items-end justify-between">
          <span className="font-semibold text-slate-700">Jami</span>
          <span className="num text-2xl font-bold tracking-tight text-slate-900">{formatUZS(fromTiyin(totalT))}</span>
        </div>

        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="To'lov turi">
          {PAY_OPTIONS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              role="radio"
              aria-checked={method === value}
              onClick={() => setMethod(value)}
              className={cn(
                'flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold ring-1 transition',
                method === value ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200 hover:ring-slate-300',
              )}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>

        {method === 'cash' && (
          <div className="flex items-center justify-between gap-3 text-sm">
            <label htmlFor="pos-received" className="text-slate-500">Mijoz berdi</label>
            <Input id="pos-received" value={received} onChange={(e) => setReceived(e.target.value)} inputMode="decimal" placeholder="Qaytim uchun" className="num h-9 w-36 text-right" />
          </div>
        )}
        {method === 'cash' && receivedT > 0 && (
          <div className={cn('flex justify-between rounded-lg px-3 py-2 text-sm font-semibold', receivedT >= totalT ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700')}>
            <span>{receivedT >= totalT ? 'Qaytim' : 'Yetmaydi'}</span>
            <span className="num">{formatUZS(fromTiyin(Math.abs(receivedT - totalT)))}</span>
          </div>
        )}
        {method === 'debt' && (
          <div className="flex gap-2">
            <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="h-10" aria-label="Mijoz">
              <option value="">Mijozni tanlang</option>
              {data?.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.balance > 0 ? ` (qarz ${formatUZS(c.balance)})` : ''}
                </option>
              ))}
            </Select>
            <Button variant="secondary" className="h-10 w-10 px-0" onClick={() => setNewCustomer({ name: '', phone: '' })} aria-label="Yangi mijoz" title="Yangi mijoz">
              <UserPlus className="size-4" />
            </Button>
          </div>
        )}

        <Button size="lg" className="h-14 w-full text-base" disabled={!cart.length} loading={submitting} onClick={checkout}>
          To'lovni yakunlash · {formatUZS(fromTiyin(totalT))}
        </Button>
      </div>
    </div>
  )

  return (
    <div className="-mx-4 -my-6 sm:-mx-6 lg:-mx-8 lg:-my-8">
      <div className="grid lg:h-[calc(100vh-4rem-var(--banner-h))] lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* product catalogue */}
        <section className="flex min-h-0 min-w-0 flex-col px-4 py-5 sm:px-6 lg:overflow-hidden lg:px-8">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">Kassa</h1>
              <p className="text-sm text-slate-500">Shtrix-kodni skanerlang yoki nomini yozib Enter bosing</p>
            </div>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onSearchKey}
              placeholder="Mahsulot nomi yoki shtrix-kod…"
              className="input h-12 rounded-2xl pl-12 text-base shadow-sm"
              aria-label="Mahsulot qidirish"
            />
          </div>
          <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
            {[{ id: '', name: 'Hammasi' }, ...(data?.categories ?? [])].map((c) => (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                className={cn(
                  'h-9 shrink-0 rounded-full px-4 text-sm font-medium ring-1 transition',
                  cat === c.id ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-slate-600 ring-slate-200 hover:ring-slate-300',
                )}
              >
                {c.name}
              </button>
            ))}
          </div>

          <div className="mt-4 min-h-0 flex-1 pb-24 lg:overflow-y-auto lg:pb-4">
            {loading ? (
              <Spinner />
            ) : products.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-16 text-center text-sm text-slate-500">
                <PackageSearch className="size-10 text-slate-300" />
                {data?.products.length ? 'Mahsulot topilmadi' : "Avval Mahsulotlar bo'limida mahsulot qo'shing"}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                {products.map((p) => {
                  const inCart = cart.find((l) => l.product_id === p.id)?.quantity ?? 0
                  const out = p.stock_quantity <= 0
                  return (
                    <button
                      key={p.id}
                      disabled={out}
                      onClick={() => addProduct(p)}
                      className={cn(
                        'group relative flex min-h-32 flex-col rounded-2xl bg-white p-3.5 text-left ring-1 transition',
                        out ? 'cursor-not-allowed opacity-50 ring-slate-200' : 'ring-slate-200 hover:-translate-y-0.5 hover:shadow-md hover:ring-brand-400 active:translate-y-0',
                        inCart > 0 && 'ring-2 ring-brand-500',
                      )}
                    >
                      {inCart > 0 && (
                        <span className="num absolute -top-2 -right-2 grid min-w-6 place-items-center rounded-full bg-brand-600 px-1.5 text-xs font-bold text-white shadow">{formatQty(inCart)}</span>
                      )}
                      <span className="grid size-9 place-items-center rounded-xl bg-navy-50 text-sm font-bold text-navy-700 transition group-hover:bg-brand-50 group-hover:text-brand-700">
                        {p.name.trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="mt-2 line-clamp-2 text-sm leading-snug font-medium text-slate-800">{p.name}</span>
                      <span className="mt-auto pt-2">
                        <span className="num block font-bold text-slate-900">{formatUZS(p.selling_price)}</span>
                        <span className={cn('num text-xs', out ? 'font-semibold text-rose-600' : p.stock_quantity <= p.min_stock ? 'font-semibold text-amber-600' : 'text-slate-500')}>
                          {out ? 'Tugagan' : `${formatQty(p.stock_quantity)} ${p.unit}`}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        {/* desktop cart */}
        <aside className="hidden min-h-0 border-l border-slate-200 bg-white lg:block">{cartPanel}</aside>
      </div>

      {/* mobile cart bar + sheet */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 p-3 backdrop-blur lg:hidden">
        <Button size="lg" className="w-full justify-between" onClick={() => setCartOpen(true)}>
          <span className="flex items-center gap-2"><ShoppingCart className="size-5" /> Savat ({formatQty(itemsCount)})</span>
          <span className="num">{formatUZS(fromTiyin(totalT))}</span>
        </Button>
      </div>
      {cartOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fade-in absolute inset-0 bg-navy-950/50" onClick={() => setCartOpen(false)} />
          <div className="pop-in absolute inset-x-0 bottom-0 flex max-h-[92vh] flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl">{cartPanel}</div>
        </div>
      )}

      <Modal
        open={!!newCustomer}
        onClose={() => setNewCustomer(null)}
        title="Yangi mijoz"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewCustomer(null)}>Bekor qilish</Button>
            <Button onClick={createCustomer}>Qo'shish</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Ism" htmlFor="nc-name">
            <Input id="nc-name" value={newCustomer?.name ?? ''} onChange={(e) => setNewCustomer((c) => c && { ...c, name: e.target.value })} />
          </Field>
          <Field label="Telefon" htmlFor="nc-phone">
            <Input id="nc-phone" type="tel" value={newCustomer?.phone ?? ''} onChange={(e) => setNewCustomer((c) => c && { ...c, phone: e.target.value })} placeholder="+998 90 123 45 67" />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!receipt}
        onClose={() => { setReceipt(null); searchRef.current?.focus() }}
        title="Sotuv yakunlandi"
        size="sm"
        footer={
          <>
            <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => window.print()}>Chop etish</Button>
            <Button data-autofocus onClick={() => { setReceipt(null); searchRef.current?.focus() }}>Yangi sotuv</Button>
          </>
        }
      >
        {receipt && <Receipt sale={receipt} storeName={store.name} />}
      </Modal>
    </div>
  )
}

function Receipt({ sale, storeName }: { sale: Sale; storeName: string }) {
  const change = sale.paid_amount != null ? sale.paid_amount - sale.total : null
  return (
    <div className="print-area rounded-xl bg-slate-50 p-4 font-mono text-[13px] text-slate-700 ring-1 ring-slate-200">
      <p className="text-center font-sans text-base font-bold text-slate-900">{storeName}</p>
      <p className="text-center text-xs text-slate-500">{formatDateTime(sale.created_at)} · #{sale.id.slice(0, 8)}</p>
      <div className="my-3 border-t border-dashed border-slate-300" />
      {sale.items.map((i) => (
        <div key={i.id} className="mb-1.5">
          <p className="text-slate-900">{i.product_name}</p>
          <p className="flex justify-between text-slate-500">
            <span>{formatQty(i.quantity)} × {formatUZS(i.unit_price, { currency: false })}</span>
            <span className="text-slate-800">{formatUZS(i.line_total, { currency: false })}</span>
          </p>
        </div>
      ))}
      <div className="my-3 border-t border-dashed border-slate-300" />
      {sale.discount > 0 && <p className="flex justify-between"><span>Chegirma</span><span>−{formatUZS(sale.discount, { currency: false })}</span></p>}
      <p className="flex justify-between text-base font-bold text-slate-900"><span>JAMI</span><span>{formatUZS(sale.total)}</span></p>
      <p className="flex justify-between"><span>To'lov</span><span>{PAYMENT_LABELS[sale.payment_method]}{sale.customer_name ? ` · ${sale.customer_name}` : ''}</span></p>
      {sale.paid_amount != null && (
        <>
          <p className="flex justify-between"><span>Berildi</span><span>{formatUZS(sale.paid_amount, { currency: false })}</span></p>
          <p className="flex justify-between font-semibold"><span>Qaytim</span><span>{formatUZS(change ?? 0, { currency: false })}</span></p>
        </>
      )}
      <p className="mt-3 text-center text-xs text-slate-500">Xaridingiz uchun rahmat!</p>
    </div>
  )
}

/** Lets the cashier type freely (e.g. "0,5"); the value is applied on blur or Enter. */
function QtyInput({ value, onCommit }: { value: number; onCommit(v: number): void }) {
  const [text, setText] = useState(formatQty(value))
  useEffect(() => setText(formatQty(value)), [value])
  const commit = () => {
    const v = parseQty(text)
    if (v === value) setText(formatQty(value))
    else onCommit(v)
  }
  return (
    <input
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
      inputMode="decimal"
      className="num h-8 w-14 border-x border-slate-200 text-center text-sm font-semibold focus:outline-none"
      aria-label="Miqdor"
    />
  )
}
