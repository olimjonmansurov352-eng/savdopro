import { ChevronRight, HandCoins, Phone, Plus, Search, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CustomerFormModal } from '../components/CustomerModals'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Field'
import { PageHeader } from '../components/ui/PageHeader'
import { EmptyState, ErrorState, Spinner } from '../components/ui/States'
import { StatCard } from '../components/ui/StatCard'
import { Segmented } from '../components/ui/Tabs'
import { useAsync } from '../hooks/useAsync'
import { useStore } from '../hooks/useAuth'
import { api } from '../services'
import { cn } from '../utils/cn'
import { formatUZS, sumMoney } from '../utils/money'

export function CustomersPage() {
  const store = useStore()
  const navigate = useNavigate()
  const { data, loading, error, reload } = useAsync(() => api.customers.list(store.id), [store.id])
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'debt'>('all')
  const [adding, setAdding] = useState(false)

  const list = useMemo(() => {
    const n = q.trim().toLowerCase()
    return (data ?? [])
      .filter((c) => (filter === 'all' || c.balance > 0) && (!n || c.name.toLowerCase().includes(n) || (c.phone ?? '').replace(/\s/g, '').includes(n.replace(/\s/g, ''))))
      .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name))
  }, [data, q, filter])

  if (error) return <ErrorState message={error} onRetry={reload} />
  const debtors = (data ?? []).filter((c) => c.balance > 0)

  return (
    <div>
      <PageHeader title="Mijozlar va nasiya" subtitle="Qarzlar, qisman to'lovlar va mijozlar ro'yxati" actions={<Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Mijoz qo'shish</Button>} />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Umumiy nasiya qoldig'i" icon={HandCoins} tone="red" loading={loading} value={formatUZS(sumMoney(debtors.map((c) => c.balance)))} />
        <StatCard label="Qarzdor mijozlar" icon={Users} tone="amber" loading={loading} value={`${debtors.length} ta`} hint={`Jami mijozlar: ${data?.length ?? 0}`} />
        <StatCard label="Jami undirilgan" icon={HandCoins} tone="green" loading={loading} value={formatUZS(sumMoney((data ?? []).map((c) => c.total_paid)))} hint="Barcha vaqt uchun" />
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ism yoki telefon" className="pl-10" aria-label="Qidirish" />
        </div>
        <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Hammasi' }, { value: 'debt', label: 'Qarzdorlar' }]} />
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <Spinner />
        ) : list.length === 0 ? (
          <EmptyState icon={Users} title={data?.length ? 'Mijoz topilmadi' : "Hali mijoz yo'q"} text="Nasiyaga savdo qilish uchun mijoz qo'shing." action={!data?.length && <Button size="sm" onClick={() => setAdding(true)}>Mijoz qo'shish</Button>} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.map((c) => (
              <li key={c.id}>
                <Link to={`/customers/${c.id}`} className="flex items-center gap-4 px-4 py-3.5 transition hover:bg-slate-50 sm:px-5">
                  <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl text-sm font-bold', c.balance > 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700')}>
                    {c.name.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-900">{c.name}</span>
                    <span className="flex items-center gap-1 text-xs text-slate-500">
                      {c.phone ? <><Phone className="size-3" /> {c.phone}</> : 'Telefon kiritilmagan'}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className={cn('num block font-semibold', c.balance > 0 ? 'text-rose-600' : 'text-emerald-700')}>{c.balance > 0 ? formatUZS(c.balance) : "Qarzi yo'q"}</span>
                    {c.total_paid > 0 && <span className="num block text-xs text-slate-500">to'langan {formatUZS(c.total_paid)}</span>}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-slate-300" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <CustomerFormModal open={adding} storeId={store.id} onClose={() => setAdding(false)} onSaved={(c) => navigate(`/customers/${c.id}`)} />
    </div>
  )
}
