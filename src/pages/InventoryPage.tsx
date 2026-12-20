import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Boxes, History, Search, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { StockMovementModal } from '../components/StockMovementModal'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Input, Select } from '../components/ui/Field'
import { PageHeader } from '../components/ui/PageHeader'
import { EmptyState, ErrorState, Spinner } from '../components/ui/States'
import { StatCard } from '../components/ui/StatCard'
import { Segmented } from '../components/ui/Tabs'
import { useAsync } from '../hooks/useAsync'
import { useStore } from '../hooks/useAuth'
import { api } from '../services'
import type { MovementType } from '../types'
import { isLowStock } from '../utils/analytics'
import { cn } from '../utils/cn'
import { formatDateTime } from '../utils/date'
import { MOVEMENT_LABELS } from '../utils/labels'
import { formatQty, formatUZS, sumMoney } from '../utils/money'

const TYPE_TONE: Record<MovementType, 'green' | 'red' | 'blue' | 'amber' | 'slate'> = { in: 'green', out: 'red', sale: 'blue', return: 'amber', adjustment: 'slate' }

export function InventoryPage() {
  const store = useStore()
  const [tab, setTab] = useState<'stock' | 'history'>('stock')
  const { data, loading, error, reload } = useAsync(async () => {
    const [products, movements] = await Promise.all([api.products.list(store.id), api.inventory.movements(store.id, { limit: 500 })])
    return { products, movements }
  }, [store.id])
  const [q, setQ] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)
  const [typeFilter, setTypeFilter] = useState<'' | MovementType>('')
  const [modal, setModal] = useState<{ productId?: string; type?: 'in' | 'out' } | null>(null)

  const products = useMemo(() => {
    const n = q.trim().toLowerCase()
    return (data?.products ?? [])
      .filter((p) => (!onlyLow || isLowStock(p)) && (!n || p.name.toLowerCase().includes(n) || (p.barcode ?? '').includes(n)))
      .sort((a, b) => Number(isLowStock(b)) - Number(isLowStock(a)) || a.name.localeCompare(b.name))
  }, [data, q, onlyLow])
  const movements = useMemo(() => {
    const n = q.trim().toLowerCase()
    return (data?.movements ?? []).filter((m) => (!typeFilter || m.type === typeFilter) && (!n || m.product_name.toLowerCase().includes(n)))
  }, [data, q, typeFilter])

  if (error) return <ErrorState message={error} onRetry={reload} />
  const all = data?.products ?? []
  const low = all.filter(isLowStock)

  return (
    <div>
      <PageHeader
        title="Ombor"
        subtitle="Qoldiqlar, kirim-chiqim operatsiyalari va harakatlar tarixi"
        actions={
          <>
            <Button variant="secondary" icon={<ArrowUpFromLine className="size-4" />} onClick={() => setModal({ type: 'out' })}>Chiqim</Button>
            <Button icon={<ArrowDownToLine className="size-4" />} onClick={() => setModal({ type: 'in' })}>Kirim</Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Ombor qiymati (tannarxda)" icon={Wallet} tone="navy" loading={loading} value={formatUZS(sumMoney(all.map((p) => p.purchase_price * Math.max(p.stock_quantity, 0))))} />
        <StatCard label="Sotuv qiymati" icon={Boxes} tone="green" loading={loading} value={formatUZS(sumMoney(all.map((p) => p.selling_price * Math.max(p.stock_quantity, 0))))} hint="Joriy qoldiqni sotish narxida" />
        <StatCard label="Kam qolgan / tugagan" icon={AlertTriangle} tone="amber" loading={loading} value={`${low.length} / ${all.filter((p) => p.stock_quantity <= 0).length}`} />
      </div>

      {low.length > 0 && tab === 'stock' && !onlyLow && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <AlertTriangle className="size-5 text-amber-600" />
          <span className="flex-1"><b>{low.length} ta mahsulot</b> minimal qoldiqqa yetgan: {low.slice(0, 4).map((p) => p.name).join(', ')}{low.length > 4 ? '…' : ''}</span>
          <button onClick={() => setOnlyLow(true)} className="font-semibold underline-offset-2 hover:underline">Ko'rsatish</button>
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Segmented value={tab} onChange={setTab} options={[{ value: 'stock', label: 'Qoldiqlar' }, { value: 'history', label: 'Tarix' }]} />
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mahsulot qidirish" className="pl-10" aria-label="Qidirish" />
        </div>
        {tab === 'stock' ? (
          <label className="flex h-11 items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-medium text-slate-600 ring-1 ring-slate-200">
            <input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} className="size-4 accent-brand-600" />
            Faqat kam qolganlar
          </label>
        ) : (
          <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as '' | MovementType)} className="sm:w-44" aria-label="Turi">
            <option value="">Barcha turlar</option>
            {Object.entries(MOVEMENT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        )}
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <Spinner />
        ) : tab === 'stock' ? (
          products.length === 0 ? (
            <EmptyState icon={Boxes} title="Mahsulot topilmadi" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead className="bg-slate-50/80">
                  <tr>
                    <th className="table-head">Mahsulot</th>
                    <th className="table-head text-right">Qoldiq</th>
                    <th className="table-head text-right">Minimal</th>
                    <th className="table-head text-right">Qiymati</th>
                    <th className="table-head text-right">Amallar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map((p) => {
                    const pct = p.min_stock > 0 ? Math.min(100, (p.stock_quantity / (p.min_stock * 3)) * 100) : 100
                    return (
                      <tr key={p.id} className="transition hover:bg-slate-50/60">
                        <td className="table-cell">
                          <p className="font-medium text-slate-900">{p.name}</p>
                          <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-slate-100">
                            <div className={cn('h-full rounded-full', p.stock_quantity <= 0 ? 'bg-rose-500' : isLowStock(p) ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${Math.max(pct, 3)}%` }} />
                          </div>
                        </td>
                        <td className="table-cell text-right">
                          <Badge tone={p.stock_quantity <= 0 ? 'red' : isLowStock(p) ? 'amber' : 'green'}>{formatQty(p.stock_quantity)} {p.unit}</Badge>
                        </td>
                        <td className="table-cell num text-right text-slate-500">{formatQty(p.min_stock)}</td>
                        <td className="table-cell num text-right">{formatUZS(p.purchase_price * p.stock_quantity)}</td>
                        <td className="table-cell">
                          <div className="flex justify-end gap-1.5">
                            <Button size="sm" variant="secondary" onClick={() => setModal({ productId: p.id, type: 'out' })} aria-label={`${p.name}: chiqim`}><ArrowUpFromLine className="size-3.5" /></Button>
                            <Button size="sm" onClick={() => setModal({ productId: p.id, type: 'in' })}><ArrowDownToLine className="size-3.5" /> Kirim</Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : movements.length === 0 ? (
          <EmptyState icon={History} title="Harakatlar yo'q" text="Kirim, chiqim va sotuvlar shu yerda ko'rinadi." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px]">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="table-head">Vaqt</th>
                  <th className="table-head">Mahsulot</th>
                  <th className="table-head">Turi</th>
                  <th className="table-head text-right">Miqdor</th>
                  <th className="table-head text-right">Qoldiq</th>
                  <th className="table-head">Izoh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => {
                  const minus = m.type === 'out' || m.type === 'sale'
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/60">
                      <td className="table-cell whitespace-nowrap text-slate-500">{formatDateTime(m.created_at)}</td>
                      <td className="table-cell font-medium">{m.product_name}</td>
                      <td className="table-cell"><Badge tone={TYPE_TONE[m.type]}>{MOVEMENT_LABELS[m.type]}</Badge></td>
                      <td className={cn('table-cell num text-right font-semibold', minus ? 'text-rose-600' : 'text-emerald-700')}>{minus ? '−' : '+'}{formatQty(m.quantity)}</td>
                      <td className="table-cell num text-right text-slate-600">{formatQty(m.stock_after)}</td>
                      <td className="table-cell max-w-[220px] truncate text-slate-500">{m.note ?? '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <StockMovementModal open={!!modal} products={all} initial={modal ?? undefined} onClose={() => setModal(null)} onDone={() => void reload()} />
    </div>
  )
}
