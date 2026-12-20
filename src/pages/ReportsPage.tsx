import { Banknote, Calculator, Receipt, ReceiptText, ShoppingBag, TrendingUp, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { MoneyTooltip } from '../components/charts/ChartTooltip'
import { Badge } from '../components/ui/Badge'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { PageHeader } from '../components/ui/PageHeader'
import { EmptyState, ErrorState, Skeleton } from '../components/ui/States'
import { StatCard } from '../components/ui/StatCard'
import { Segmented } from '../components/ui/Tabs'
import { useAsync } from '../hooks/useAsync'
import { useStore } from '../hooks/useAuth'
import { useToast } from '../hooks/ToastContext'
import { api } from '../services'
import type { Sale } from '../types'
import { buildSeries, paymentSplit, summarize, topProducts, type Granularity } from '../utils/analytics'
import { addDays, addMonths, formatDateTime, startOfDay, startOfMonth, startOfWeek, toDateKey } from '../utils/date'
import { errorMessage } from '../utils/errors'
import { PAYMENT_LABELS } from '../utils/labels'
import { formatCompact, formatQty, formatUZS } from '../utils/money'

const PERIODS: Record<Granularity, { buckets: number; label: string; start: () => Date }> = {
  day: { buckets: 14, label: "So'nggi 14 kun", start: () => addDays(startOfDay(), -13) },
  week: { buckets: 12, label: "So'nggi 12 hafta", start: () => addDays(startOfWeek(), -7 * 11) },
  month: { buckets: 12, label: "So'nggi 12 oy", start: () => addMonths(startOfMonth(), -11) },
}

export function ReportsPage() {
  const store = useStore()
  const toast = useToast()
  const [g, setG] = useState<Granularity>('day')
  const [cancelling, setCancelling] = useState<Sale | null>(null)
  const { data, loading, error, reload } = useAsync(async () => {
    const from = PERIODS[g].start()
    const [sales, expenses] = await Promise.all([
      api.sales.list(store.id, { from: from.toISOString() }),
      api.expenses.list(store.id, { from: toDateKey(from) }),
    ])
    return { sales, expenses }
  }, [store.id, g])

  const sum = useMemo(() => summarize(data?.sales ?? [], data?.expenses ?? []), [data])
  const series = useMemo(() => (data ? buildSeries(data.sales, data.expenses, g, PERIODS[g].buckets) : []), [data, g])
  const top = useMemo(() => topProducts(data?.sales ?? [], 8), [data])
  const split = useMemo(() => paymentSplit(data?.sales ?? []), [data])

  if (error) return <ErrorState message={error} onRetry={reload} />
  const margin = sum.revenue > 0 ? Math.round((sum.grossProfit / sum.revenue) * 1000) / 10 : 0
  const splitTotal = split.cash + split.card + split.debt || 1

  return (
    <div>
      <PageHeader
        title="Hisobotlar"
        subtitle={`${PERIODS[g].label} · faqat yakunlangan sotuvlar hisoblanadi`}
        actions={<Segmented value={g} onChange={setG} options={[{ value: 'day', label: 'Kunlik' }, { value: 'week', label: 'Haftalik' }, { value: 'month', label: 'Oylik' }]} />}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tushum" icon={Banknote} tone="green" loading={loading} value={formatUZS(sum.revenue)} hint={`${sum.salesCount} ta sotuv · o'rtacha ${formatUZS(sum.averageCheck)}`} />
        <StatCard label="Yalpi foyda" icon={TrendingUp} tone="navy" loading={loading} value={formatUZS(sum.grossProfit)} hint={`Tannarx ${formatUZS(sum.cogs)} · marja ${String(margin).replace('.', ',')}%`} />
        <StatCard label="Xarajatlar" icon={Receipt} tone="violet" loading={loading} value={formatUZS(sum.expenses)} />
        <StatCard label="Sof foyda" icon={Calculator} tone={sum.netProfit < 0 ? 'red' : 'green'} loading={loading} value={<span className={sum.netProfit < 0 ? 'text-rose-600' : ''}>{formatUZS(sum.netProfit)}</span>} hint="Yalpi foyda − xarajatlar" />
      </div>

      <section className="card mt-6 p-5">
        <h2 className="font-semibold text-slate-900">Tushum, xarajat va sof foyda</h2>
        <p className="mb-4 text-sm text-slate-500">{g === 'day' ? 'Kunlar' : g === 'week' ? 'Haftalar (dushanbadan)' : 'Oylar'} kesimida</p>
        {loading ? (
          <Skeleton className="h-80" />
        ) : (
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} margin={{ left: 0, right: 5, top: 14 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} minTickGap={12} />
                <YAxis tickFormatter={formatCompact} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} width={56} />
                <Tooltip content={<MoneyTooltip />} cursor={{ fill: '#f1f5f9' }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
                <Bar dataKey="revenue" name="Tushum" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={36} />
                <Bar dataKey="expenses" name="Xarajat" fill="#cbd5e1" radius={[6, 6, 0, 0]} maxBarSize={36} />
                <Line type="monotone" dataKey="net" name="Sof foyda" stroke="#0f1c36" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <section className="card overflow-hidden lg:col-span-3">
          <h2 className="px-5 pt-5 pb-3 font-semibold text-slate-900">Eng ko'p sotilgan mahsulotlar</h2>
          {top.length === 0 ? (
            <EmptyState icon={ShoppingBag} title="Bu davrda sotuv yo'q" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px]">
                <thead className="bg-slate-50/80">
                  <tr>
                    <th className="table-head">#</th>
                    <th className="table-head">Mahsulot</th>
                    <th className="table-head text-right">Soni</th>
                    <th className="table-head text-right">Tushum</th>
                    <th className="table-head text-right">Foyda</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {top.map((p, i) => (
                    <tr key={p.name} className="hover:bg-slate-50/60">
                      <td className="table-cell text-slate-400">{i + 1}</td>
                      <td className="table-cell">
                        <p className="font-medium">{p.name}</p>
                        <div className="mt-1 h-1.5 w-full max-w-48 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-brand-500" style={{ width: `${(p.revenue / top[0].revenue) * 100}%` }} />
                        </div>
                      </td>
                      <td className="table-cell num text-right">{formatQty(p.quantity)}</td>
                      <td className="table-cell num text-right font-semibold">{formatUZS(p.revenue, { currency: false })}</td>
                      <td className="table-cell num text-right text-emerald-700">{formatUZS(p.profit, { currency: false })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="card p-5 lg:col-span-2">
          <h2 className="font-semibold text-slate-900">To'lov turlari</h2>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100">
            <div className="bg-brand-500" style={{ width: `${(split.cash / splitTotal) * 100}%` }} />
            <div className="bg-navy-700" style={{ width: `${(split.card / splitTotal) * 100}%` }} />
            <div className="bg-amber-400" style={{ width: `${(split.debt / splitTotal) * 100}%` }} />
          </div>
          <ul className="mt-5 space-y-3">
            {([['cash', 'bg-brand-500'], ['card', 'bg-navy-700'], ['debt', 'bg-amber-400']] as const).map(([k, color]) => (
              <li key={k} className="flex items-center gap-3 text-sm">
                <span className={`size-3 rounded-full ${color}`} />
                <span className="flex-1 text-slate-600">{PAYMENT_LABELS[k]}</span>
                <span className="num font-semibold">{formatUZS(split[k])}</span>
                <span className="num w-12 text-right text-slate-400">{Math.round((split[k] / splitTotal) * 100)}%</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card mt-6 overflow-hidden">
        <h2 className="px-5 pt-5 pb-3 font-semibold text-slate-900">Sotuvlar tarixi</h2>
        {!data?.sales.length ? (
          <EmptyState icon={ReceiptText} title="Sotuv yo'q" />
        ) : (
          <div className="max-h-[520px] overflow-auto">
            <table className="w-full min-w-[720px]">
              <thead className="sticky top-0 bg-slate-50">
                <tr>
                  <th className="table-head">Vaqt</th>
                  <th className="table-head">Mahsulotlar</th>
                  <th className="table-head">To'lov</th>
                  <th className="table-head text-right">Summa</th>
                  <th className="table-head text-right">Foyda</th>
                  <th className="table-head w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.sales.slice(0, 300).map((s) => {
                  const off = s.status === 'cancelled'
                  return (
                    <tr key={s.id} className={off ? 'bg-slate-50/50 text-slate-400' : 'hover:bg-slate-50/60'}>
                      <td className="table-cell whitespace-nowrap">{formatDateTime(s.created_at)}</td>
                      <td className="table-cell max-w-[300px] truncate" title={s.items.map((i) => `${i.product_name} × ${formatQty(i.quantity)}`).join(', ')}>
                        {s.items.map((i) => `${i.product_name} × ${formatQty(i.quantity)}`).join(', ')}
                      </td>
                      <td className="table-cell">
                        {off ? <Badge>Bekor qilingan</Badge> : <Badge tone={s.payment_method === 'cash' ? 'green' : s.payment_method === 'card' ? 'blue' : 'amber'}>{PAYMENT_LABELS[s.payment_method]}{s.customer_name ? ` · ${s.customer_name}` : ''}</Badge>}
                      </td>
                      <td className={'table-cell num text-right font-semibold ' + (off ? 'line-through' : '')}>{formatUZS(s.total, { currency: false })}</td>
                      <td className="table-cell num text-right">{off ? '—' : formatUZS(s.total - s.cost_total, { currency: false })}</td>
                      <td className="table-cell">
                        {!off && store.role !== 'cashier' && (
                          <button onClick={() => setCancelling(s)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Sotuvni bekor qilish" title="Bekor qilish">
                            <Undo2 className="size-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={!!cancelling}
        title="Sotuvni bekor qilish"
        message={`${cancelling ? formatUZS(cancelling.total) : ''} lik sotuv bekor qilinadi: mahsulotlar omborga qaytadi${cancelling?.payment_method === 'debt' ? ', nasiya qarzi o\u2018chiriladi' : ''}. Bu amal hisobotlardan sotuvni chiqaradi.`}
        confirmText="Bekor qilish"
        onClose={() => setCancelling(null)}
        onConfirm={async () => {
          try {
            await api.sales.cancel(cancelling!.id)
            toast.success('Sotuv bekor qilindi')
            void reload()
          } catch (e) {
            toast.error(errorMessage(e))
          }
        }}
      />
    </div>
  )
}
