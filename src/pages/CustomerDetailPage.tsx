import { ArrowDownLeft, ArrowLeft, ArrowUpRight, HandCoins, Pencil, Phone, Plus, Trash2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CustomerFormModal, DebtModal, PaymentModal } from '../components/CustomerModals'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState, ErrorState, Spinner } from '../components/ui/States'
import { useAsync } from '../hooks/useAsync'
import { useStore } from '../hooks/useAuth'
import { useToast } from '../hooks/ToastContext'
import { api } from '../services'
import { cn } from '../utils/cn'
import { formatDate, formatDateTime } from '../utils/date'
import { errorMessage } from '../utils/errors'
import { formatUZS, toTiyin } from '../utils/money'

export function CustomerDetailPage() {
  const { id = '' } = useParams()
  const store = useStore()
  const toast = useToast()
  const navigate = useNavigate()
  const { data, loading, error, reload } = useAsync(async () => {
    const [customer, debts, payments] = await Promise.all([api.customers.get(id), api.customers.debts(id), api.customers.payments(id)])
    return { customer, debts, payments }
  }, [id])
  const [modal, setModal] = useState<'edit' | 'debt' | 'pay' | 'delete' | null>(null)

  if (loading && !data) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={reload} />
  const c = data?.customer
  if (!c) return <ErrorState message="Mijoz topilmadi" />

  const timeline = [
    ...data!.debts.map((d) => ({ kind: 'debt' as const, id: d.id, at: d.created_at, amount: d.amount, note: d.note, debt: d })),
    ...data!.payments.map((p) => ({ kind: 'pay' as const, id: p.id, at: p.created_at, amount: p.amount, note: p.note, method: p.method })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  return (
    <div>
      <Link to="/customers" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Mijozlar
      </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-6 lg:col-span-1">
          <div className="flex items-start gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-navy-900 text-xl font-bold text-white">{c.name.charAt(0).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-bold text-slate-900">{c.name}</h1>
              {c.phone ? (
                <a href={`tel:${c.phone.replace(/\s/g, '')}`} className="mt-1 inline-flex items-center gap-1.5 text-sm text-brand-700 hover:underline"><Phone className="size-3.5" /> {c.phone}</a>
              ) : (
                <p className="mt-1 text-sm text-slate-500">Telefon kiritilmagan</p>
              )}
            </div>
            <button onClick={() => setModal('edit')} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Tahrirlash"><Pencil className="size-4" /></button>
          </div>
          {c.note && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{c.note}</p>}

          <div className={cn('mt-6 rounded-2xl p-5', c.balance > 0 ? 'bg-rose-50' : 'bg-emerald-50')}>
            <p className={cn('text-sm font-medium', c.balance > 0 ? 'text-rose-700' : 'text-emerald-700')}>Joriy qarz</p>
            <p className={cn('num mt-1 text-3xl font-bold tracking-tight', c.balance > 0 ? 'text-rose-700' : 'text-emerald-700')}>{formatUZS(c.balance)}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div><p className="text-slate-500">Jami qarz</p><p className="num font-semibold text-slate-800">{formatUZS(c.total_debt)}</p></div>
              <div><p className="text-slate-500">Jami to'langan</p><p className="num font-semibold text-slate-800">{formatUZS(c.total_paid)}</p></div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="dark" icon={<Plus className="size-4" />} onClick={() => setModal('debt')}>Qarz yozish</Button>
            <Button icon={<Wallet className="size-4" />} disabled={c.balance <= 0} onClick={() => setModal('pay')}>To'lov olish</Button>
          </div>
          <button
            onClick={() => (c.balance > 0 ? toast.error("Qarzi bor mijozni o'chirib bo'lmaydi") : setModal('delete'))}
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-rose-600"
          >
            <Trash2 className="size-4" /> Mijozni o'chirish
          </button>
        </section>

        <section className="card overflow-hidden lg:col-span-2">
          <div className="px-5 pt-5 pb-3">
            <h2 className="font-semibold text-slate-900">Qarz va to'lovlar tarixi</h2>
            <p className="text-sm text-slate-500">To'lovlar eng eski qarzdan boshlab yopiladi</p>
          </div>
          {timeline.length === 0 ? (
            <EmptyState icon={HandCoins} title="Hali yozuv yo'q" text="Nasiya savdo yoki qo'lda yozilgan qarzlar shu yerda ko'rinadi." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {timeline.map((t) => (
                <li key={t.kind + t.id} className="flex items-center gap-4 px-5 py-3.5">
                  <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', t.kind === 'debt' ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600')}>
                    {t.kind === 'debt' ? <ArrowUpRight className="size-4" /> : <ArrowDownLeft className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">
                      {t.kind === 'debt' ? (t.debt.sale_id ? 'Nasiya savdo' : 'Qarz yozildi') : `To'lov (${t.method === 'card' ? 'karta' : 'naqd'})`}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {formatDateTime(t.at)}
                      {t.note && t.note !== 'Nasiya savdo' ? ` · ${t.note}` : ''}
                      {t.kind === 'debt' && t.debt.due_date ? ` · muddat ${formatDate(t.debt.due_date)}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={cn('num text-sm font-semibold', t.kind === 'debt' ? 'text-rose-600' : 'text-emerald-700')}>
                      {t.kind === 'debt' ? '+' : '−'}{formatUZS(t.amount)}
                    </p>
                    {t.kind === 'debt' && (
                      toTiyin(t.debt.paid_amount) >= toTiyin(t.debt.amount) ? <Badge tone="green">Yopilgan</Badge>
                        : t.debt.paid_amount > 0 ? <Badge tone="amber">Qoldi {formatUZS(t.debt.amount - t.debt.paid_amount)}</Badge>
                        : <Badge tone="red">To'lanmagan</Badge>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <CustomerFormModal open={modal === 'edit'} storeId={store.id} customer={c} onClose={() => setModal(null)} onSaved={() => void reload()} />
      <DebtModal open={modal === 'debt'} storeId={store.id} customer={c} onClose={() => setModal(null)} onSaved={() => void reload()} />
      <PaymentModal open={modal === 'pay'} customer={c} onClose={() => setModal(null)} onSaved={() => void reload()} />
      <ConfirmDialog
        open={modal === 'delete'}
        title="Mijozni o'chirish"
        message={`"${c.name}" va uning barcha qarz tarixi o'chiriladi.`}
        confirmText="O'chirish"
        onClose={() => setModal(null)}
        onConfirm={async () => {
          try {
            await api.customers.remove(c.id)
            toast.success("Mijoz o'chirildi")
            navigate('/customers')
          } catch (e) {
            toast.error(errorMessage(e))
          }
        }}
      />
    </div>
  )
}
