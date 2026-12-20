import { AlertTriangle, ArrowRight, Banknote, Boxes, HandCoins, Package, Receipt, TrendingUp, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { MoneyTooltip } from '../components/charts/ChartTooltip'
import { Badge } from '../components/ui/Badge'
import { PageHeader } from '../components/ui/PageHeader'
import { ErrorState, Skeleton } from '../components/ui/States'
import { StatCard } from '../components/ui/StatCard'
import { useAsync } from '../hooks/useAsync'
import { useAuth, useStore } from '../hooks/useAuth'
import { api } from '../services'
import { buildSeries, isLowStock, summarize } from '../utils/analytics'
import { addDays, formatDate, formatDateTime, startOfDay, startOfMonth, toDateKey, todayKey } from '../utils/date'
import { formatCompact, formatQty, formatUZS, sumMoney } from '../utils/money'
import { PAYMENT_LABELS } from '../utils/labels'

export function DashboardPage() {
  const store = useStore()
  const { user } = useAuth()
  const { data, loading, error, reload } = useAsync(async () => {
    const from = addDays(startOfDay(), -13)
    const monthStart = startOfMonth()
    const earliest = from < monthStart ? from : monthStart
    const [sales, products, expenses, customers] = await Promise.all([
      api.sales.list(store.id, { from: earliest.toISOString() }),
      api.products.list(store.id),
      api.expenses.list(store.id, { from: toDateKey(earliest) }),
      api.customers.list(store.id),
    ])
    return { sales, products, expenses, customers }
  }, [store.id])

  if (error) return <ErrorState message={error} onRetry={reload} />

  const t0 = startOfDay().toISOString()
  const today = todayKey()
  const monthKeyStart = toDateKey(startOfMonth())
  const todaySales = data?.sales.filter((s) => s.created_at >= t0) ?? []
  const todayExpenses = data?.expenses.filter((e) => e.expense_date === today) ?? []
  const monthExpenses = data?.expenses.filter((e) => e.expense_date >= monthKeyStart) ?? []
  const todaySum = summarize(todaySales, todayExpenses)
  const lowStock = data?.products.filter(isLowStock) ?? []
  const debtTotal = sumMoney(data?.customers.map((c) => Math.max(c.balance, 0)) ?? [])
  const debtors = data?.customers.filter((c) => c.balance > 0).length ?? 0
  const series = data ? buildSeries(data.sales, data.expenses, 'day', 14) : []
  const recent = data?.sales.slice(0, 8) ?? []
  const hello = user?.fullName ? `Salom, ${user.fullName.split(' ')[0]}!` : 'Salom!'

  return (
    <div>
      <PageHeader title={hello} subtitle={`${formatDate(new Date())} · ${store.name}`} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Bugungi tushum" icon={Banknote} tone="green" loading={loading} value={formatUZS(todaySum.revenue)} hint={`${todaySum.salesCount} ta sotuv · o'rtacha chek ${formatUZS(todaySum.averageCheck)}`} />
        <StatCard
          label="Bugungi sof foyda"
          icon={TrendingUp}
          tone="navy"
          loading={loading}
          value={<span className={todaySum.netProfit < 0 ? 'text-rose-600' : ''}>{formatUZS(todaySum.netProfit)}</span>}
          hint={`Yalpi ${formatUZS(todaySum.grossProfit)} − xarajat ${formatUZS(todaySum.expenses)}`}
        />
        <StatCard label="Mijozlardagi nasiya" icon={HandCoins} tone="red" loading={loading} value={formatUZS(debtTotal)} hint={`${debtors} ta qarzdor mijoz`} />
        <StatCard label="Jami mahsulotlar" icon={Package} tone="blue" loading={loading} value={`${data?.products.length ?? 0} ta`} hint={`Ombor qiymati ${formatUZS(sumMoney(data?.products.map((p) => p.purchase_price * p.stock_quantity) ?? []))}`} />
        <StatCard label="Kam qolgan mahsulotlar" icon={AlertTriangle} tone="amber" loading={loading} value={`${lowStock.length} ta`} hint={lowStock.length ? `${lowStock.filter((p) => p.stock_quantity <= 0).length} tasi tugagan` : 'Hammasi yetarli'} />
        <StatCard label="Shu oy xarajatlari" icon={Receipt} tone="violet" loading={loading} value={formatUZS(sumMoney(monthExpenses.map((e) => e.amount)))} hint={`Bugun: ${formatUZS(todaySum.expenses)}`} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <section className="card p-5 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-slate-900">Savdo dinamikasi</h2>
              <p className="text-sm text-slate-500">So'nggi 14 kun: tushum va yalpi foyda</p>
            </div>
            <Link to="/reports" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
              Batafsil <ArrowRight className="size-4" />
            </Link>
          </div>
          {loading ? (
            <Skeleton className="h-72" />
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 14, right: 5, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gProf" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#223359" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="#223359" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={16} />
                  <YAxis tickFormatter={formatCompact} tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={false} width={56} />
                  <Tooltip content={<MoneyTooltip />} />
                  <Area type="monotone" dataKey="revenue" name="Tushum" stroke="#10b981" strokeWidth={2.5} fill="url(#gRev)" />
                  <Area type="monotone" dataKey="profit" name="Yalpi foyda" stroke="#223359" strokeWidth={2} fill="url(#gProf)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card flex flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Kam qolganlar</h2>
            <Link to="/inventory" className="text-sm font-semibold text-brand-700 hover:underline">Ombor</Link>
          </div>
          {loading ? (
            <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
          ) : lowStock.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center text-sm text-slate-500">
              <Boxes className="size-8 text-brand-500" /> Barcha mahsulotlar yetarli.
            </div>
          ) : (
            <ul className="-mx-2 divide-y divide-slate-100">
              {lowStock.slice(0, 7).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{p.name}</p>
                    <p className="text-xs text-slate-500">Minimal: {formatQty(p.min_stock)} {p.unit}</p>
                  </div>
                  <Badge tone={p.stock_quantity <= 0 ? 'red' : 'amber'}>{p.stock_quantity <= 0 ? 'Tugagan' : `${formatQty(p.stock_quantity)} ${p.unit}`}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card mt-6 overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div>
            <h2 className="font-semibold text-slate-900">So'nggi tranzaksiyalar</h2>
            <p className="text-sm text-slate-500">Oxirgi sotuvlar</p>
          </div>
          <Link to="/reports" className="text-sm font-semibold text-brand-700 hover:underline">Barchasi</Link>
        </div>
        {loading ? (
          <div className="space-y-2 p-5">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : recent.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-5 pb-10 pt-4 text-center text-sm text-slate-500">
            <Wallet className="size-8 text-brand-500" /> Hali sotuv yo'q.
            <Link to="/pos" className="font-semibold text-brand-700 hover:underline">Birinchi sotuvni qiling</Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="table-head">Vaqt</th>
                  <th className="table-head">Mahsulotlar</th>
                  <th className="table-head">To'lov</th>
                  <th className="table-head text-right">Summa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recent.map((s) => (
                  <tr key={s.id} className="transition hover:bg-slate-50/60">
                    <td className="table-cell whitespace-nowrap text-slate-500">{formatDateTime(s.created_at)}</td>
                    <td className="table-cell max-w-[280px] truncate">{s.items.map((i) => i.product_name).join(', ')}</td>
                    <td className="table-cell">
                      {s.status === 'cancelled' ? (
                        <Badge tone="slate">Bekor qilingan</Badge>
                      ) : (
                        <Badge tone={s.payment_method === 'cash' ? 'green' : s.payment_method === 'card' ? 'blue' : 'amber'}>
                          {PAYMENT_LABELS[s.payment_method]}
                          {s.customer_name ? ` · ${s.customer_name}` : ''}
                        </Badge>
                      )}
                    </td>
                    <td className={'table-cell num text-right font-semibold ' + (s.status === 'cancelled' ? 'text-slate-400 line-through' : '')}>{formatUZS(s.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
