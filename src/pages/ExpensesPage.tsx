import { Pencil, Plus, Receipt, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { MoneyTooltip } from '../components/charts/ChartTooltip'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { Field, Input, Select } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { PageHeader } from '../components/ui/PageHeader'
import { EmptyState, ErrorState, Spinner } from '../components/ui/States'
import { useAsync } from '../hooks/useAsync'
import { useStore } from '../hooks/useAuth'
import { useToast } from '../hooks/ToastContext'
import { api } from '../services'
import type { Expense } from '../types'
import { expensesByCategory } from '../utils/analytics'
import { addDays, addMonths, formatDate, formatMonth, monthKey, parseDateKey, startOfMonth, toDateKey, todayKey } from '../utils/date'
import { errorMessage } from '../utils/errors'
import { EXPENSE_CATEGORIES } from '../utils/labels'
import { formatCompact, formatUZS, parseMoney, sumMoney } from '../utils/money'

type Preset = 'month' | 'prev' | '30' | 'custom'
const COLORS = ['#0f1c36', '#10b981', '#2f4470', '#34d399', '#6079a8', '#a7f3d0', '#94a3b8', '#065f46']

function rangeFor(p: Preset): { from: string; to: string } {
  const now = new Date()
  if (p === 'month') return { from: toDateKey(startOfMonth(now)), to: todayKey() }
  if (p === 'prev') {
    const s = addMonths(startOfMonth(now), -1)
    return { from: toDateKey(s), to: toDateKey(addDays(startOfMonth(now), -1)) }
  }
  return { from: toDateKey(addDays(now, -29)), to: todayKey() }
}

export function ExpensesPage() {
  const store = useStore()
  const toast = useToast()
  const [preset, setPreset] = useState<Preset>('month')
  const [range, setRange] = useState(rangeFor('month'))
  const [cat, setCat] = useState('')
  const [editing, setEditing] = useState<Expense | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Expense | null>(null)

  const { data, loading, error, reload } = useAsync(() => api.expenses.list(store.id, range), [store.id, range.from, range.to])
  const monthly = useAsync(() => api.expenses.list(store.id, { from: toDateKey(addMonths(startOfMonth(), -5)) }), [store.id])

  const list = useMemo(() => (data ?? []).filter((e) => !cat || e.category === cat), [data, cat])
  const byCat = useMemo(() => expensesByCategory(data ?? []), [data])
  const months = useMemo(() => {
    const keys = Array.from({ length: 6 }, (_, i) => monthKey(addMonths(startOfMonth(), i - 5)))
    const sums = new Map(keys.map((k) => [k, [] as number[]]))
    for (const e of monthly.data ?? []) sums.get(e.expense_date.slice(0, 7))?.push(e.amount)
    return keys.map((k) => ({ label: formatMonth(k).replace(/ \d{4}$/, ''), amount: sumMoney(sums.get(k)!) }))
  }, [monthly.data])
  const categories = useMemo(() => [...new Set([...EXPENSE_CATEGORIES, ...(data ?? []).map((e) => e.category)])], [data])

  const refresh = () => {
    void reload()
    void monthly.reload()
  }

  if (error) return <ErrorState message={error} onRetry={reload} />
  const total = sumMoney(list.map((e) => e.amount))

  return (
    <div>
      <PageHeader title="Xarajatlar" subtitle="Ijara, kommunal, ish haqi va boshqa do'kon xarajatlari" actions={<Button icon={<Plus className="size-4" />} onClick={() => setEditing(null)}>Xarajat qo'shish</Button>} />

      <div className="card mb-6 flex flex-col gap-3 p-3 lg:flex-row lg:items-end">
        <Field label="Davr" className="lg:w-48">
          <Select
            value={preset}
            onChange={(e) => {
              const p = e.target.value as Preset
              setPreset(p)
              if (p !== 'custom') setRange(rangeFor(p))
            }}
          >
            <option value="month">Shu oy</option>
            <option value="prev">O'tgan oy</option>
            <option value="30">So'nggi 30 kun</option>
            <option value="custom">Boshqa sana</option>
          </Select>
        </Field>
        <Field label="Dan" htmlFor="ex-from" className="lg:w-44">
          <Input id="ex-from" type="date" value={range.from} max={range.to} onChange={(e) => { setPreset('custom'); setRange((r) => ({ ...r, from: e.target.value })) }} />
        </Field>
        <Field label="Gacha" htmlFor="ex-to" className="lg:w-44">
          <Input id="ex-to" type="date" value={range.to} min={range.from} onChange={(e) => { setPreset('custom'); setRange((r) => ({ ...r, to: e.target.value })) }} />
        </Field>
        <Field label="Toifa" className="lg:w-48">
          <Select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Barcha toifalar</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
        <div className="rounded-xl bg-navy-950 px-4 py-2.5 text-white lg:ml-auto lg:text-right">
          <p className="text-xs text-navy-200">Tanlangan davr jami</p>
          <p className="num text-xl font-bold">{formatUZS(total)}</p>
        </div>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold text-slate-900">Oylik xarajatlar</h2>
          <p className="mb-4 text-sm text-slate-500">So'nggi 6 oy</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} margin={{ left: 0, right: 5, top: 14 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={formatCompact} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} width={56} />
                <Tooltip content={<MoneyTooltip />} cursor={{ fill: '#f1f5f9' }} />
                <Bar dataKey="amount" name="Xarajat" radius={[8, 8, 0, 0]}>
                  {months.map((_, i) => <Cell key={i} fill={i === months.length - 1 ? '#10b981' : '#223359'} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card p-5">
          <h2 className="font-semibold text-slate-900">Toifalar bo'yicha</h2>
          <p className="mb-4 text-sm text-slate-500">Tanlangan davr</p>
          {byCat.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">Bu davrda xarajat yo'q</p>
          ) : (
            <ul className="space-y-3">
              {byCat.map((c, i) => {
                const max = byCat[0].amount || 1
                return (
                  <li key={c.category}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="font-medium">{c.category}</span>
                      <span className="num text-slate-600">{formatUZS(c.amount)}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full transition-all" style={{ width: `${(c.amount / max) * 100}%`, background: COLORS[i % COLORS.length] }} />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="card overflow-hidden">
        <h2 className="px-5 pt-5 pb-3 font-semibold text-slate-900">Xarajatlar tarixi</h2>
        {loading ? (
          <Spinner />
        ) : list.length === 0 ? (
          <EmptyState icon={Receipt} title="Xarajat topilmadi" text="Tanlangan davr uchun xarajat qayd etilmagan." action={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditing(null)}>Qo'shish</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="table-head">Sana</th>
                  <th className="table-head">Toifa</th>
                  <th className="table-head">Izoh</th>
                  <th className="table-head text-right">Summa</th>
                  <th className="table-head w-24" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((e) => (
                  <tr key={e.id} className="group hover:bg-slate-50/60">
                    <td className="table-cell whitespace-nowrap text-slate-500">{formatDate(e.expense_date)}</td>
                    <td className="table-cell"><Badge tone="navy">{e.category}</Badge></td>
                    <td className="table-cell max-w-[280px] truncate">{e.description || '—'}</td>
                    <td className="table-cell num text-right font-semibold">{formatUZS(e.amount)}</td>
                    <td className="table-cell">
                      <div className="flex justify-end gap-1 opacity-70 group-hover:opacity-100">
                        <button onClick={() => setEditing(e)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Tahrirlash"><Pencil className="size-4" /></button>
                        <button onClick={() => setDeleting(e)} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600" aria-label="O'chirish"><Trash2 className="size-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ExpenseModal open={editing !== undefined} expense={editing ?? null} storeId={store.id} categories={categories} onClose={() => setEditing(undefined)} onSaved={refresh} />
      <ConfirmDialog
        open={!!deleting}
        title="Xarajatni o'chirish"
        message={`${deleting ? formatUZS(deleting.amount) : ''} miqdoridagi "${deleting?.category}" xarajati o'chiriladi.`}
        confirmText="O'chirish"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          try {
            await api.expenses.remove(deleting!.id)
            toast.success("Xarajat o'chirildi")
            refresh()
          } catch (e) {
            toast.error(errorMessage(e))
          }
        }}
      />
    </div>
  )
}

function ExpenseModal({ open, expense, storeId, categories, onClose, onSaved }: { open: boolean; expense: Expense | null; storeId: string; categories: string[]; onClose(): void; onSaved(): void }) {
  const toast = useToast()
  const [f, setF] = useState({ category: 'Ijara', amount: '', description: '', expense_date: todayKey() })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setError(null)
    setF(expense ? { category: expense.category, amount: String(expense.amount), description: expense.description ?? '', expense_date: expense.expense_date } : { category: 'Ijara', amount: '', description: '', expense_date: todayKey() })
  }, [open, expense])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const amount = parseMoney(f.amount)
    if (!(amount > 0)) return setError("Summani kiriting")
    if (!f.expense_date || parseDateKey(f.expense_date) > new Date()) return setError("Sana noto'g'ri")
    setBusy(true)
    setError(null)
    try {
      const input = { category: f.category.trim() || 'Boshqa', amount, description: f.description.trim() || null, expense_date: f.expense_date }
      if (expense) await api.expenses.update(expense.id, input)
      else await api.expenses.create(storeId, input)
      toast.success(expense ? 'Xarajat yangilandi' : "Xarajat qo'shildi")
      onSaved()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={expense ? 'Xarajatni tahrirlash' : 'Yangi xarajat'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Bekor qilish</Button>
          <Button type="submit" form="expense-form" loading={busy}>Saqlash</Button>
        </>
      }
    >
      <form id="expense-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Toifa" htmlFor="e-cat">
          <Input id="e-cat" list="expense-cats" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
          <datalist id="expense-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="Summa, so'm" htmlFor="e-amount">
          <Input id="e-amount" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} inputMode="decimal" placeholder="500 000" />
        </Field>
        <Field label="Sana" htmlFor="e-date">
          <Input id="e-date" type="date" value={f.expense_date} max={todayKey()} onChange={(e) => setF({ ...f, expense_date: e.target.value })} />
        </Field>
        <Field label="Izoh" htmlFor="e-desc">
          <Input id="e-desc" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Masalan, dekabr ijarasi" />
        </Field>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 sm:col-span-2" role="alert">{error}</p>}
      </form>
    </Modal>
  )
}
