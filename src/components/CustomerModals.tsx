import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useToast } from '../hooks/ToastContext'
import { api } from '../services'
import type { Customer, CustomerWithBalance } from '../types'
import { cn } from '../utils/cn'
import { errorMessage } from '../utils/errors'
import { newId } from '../utils/id'
import { formatUZS, parseMoney, toTiyin } from '../utils/money'
import { Button } from './ui/Button'
import { Field, Input, Textarea } from './ui/Field'
import { Modal } from './ui/Modal'

export function CustomerFormModal({ open, storeId, customer, onClose, onSaved }: { open: boolean; storeId: string; customer?: Customer | null; onClose(): void; onSaved(c: Customer): void }) {
  const toast = useToast()
  const [f, setF] = useState({ name: '', phone: '', note: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (open) {
      setF({ name: customer?.name ?? '', phone: customer?.phone ?? '', note: customer?.note ?? '' })
      setError(null)
    }
  }, [open, customer])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!f.name.trim()) return setError('Ismni kiriting')
    setBusy(true)
    try {
      const input = { name: f.name.trim(), phone: f.phone.trim() || null, note: f.note.trim() || null }
      const c = customer ? await api.customers.update(customer.id, input) : await api.customers.create(storeId, input)
      toast.success(customer ? "Ma'lumotlar yangilandi" : "Mijoz qo'shildi")
      onSaved(c)
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open={open} onClose={onClose} title={customer ? 'Mijozni tahrirlash' : 'Yangi mijoz'} size="sm" footer={<><Button variant="secondary" onClick={onClose}>Bekor qilish</Button><Button type="submit" form="customer-form" loading={busy}>Saqlash</Button></>}>
      <form id="customer-form" onSubmit={submit} className="space-y-4">
        <Field label="Ism" htmlFor="c-name"><Input id="c-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Dilshod aka" /></Field>
        <Field label="Telefon" htmlFor="c-phone"><Input id="c-phone" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+998 90 123 45 67" /></Field>
        <Field label="Izoh" htmlFor="c-note"><Textarea id="c-note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Manzil, qo'shimcha ma'lumot" /></Field>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
      </form>
    </Modal>
  )
}

export function DebtModal({ open, storeId, customer, onClose, onSaved }: { open: boolean; storeId: string; customer: CustomerWithBalance; onClose(): void; onSaved(): void }) {
  const toast = useToast()
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [due, setDue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (open) {
      setAmount('')
      setNote('')
      setDue('')
      setError(null)
    }
  }, [open])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const a = parseMoney(amount)
    if (!(a > 0)) return setError('Summani kiriting')
    setBusy(true)
    try {
      await api.customers.addDebt(storeId, { customerId: customer.id, amount: a, note: note.trim() || null, dueDate: due || null })
      toast.success('Qarz yozildi')
      onSaved()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="Qarz yozish" description={customer.name} size="sm" footer={<><Button variant="secondary" onClick={onClose}>Bekor qilish</Button><Button type="submit" form="debt-form" variant="dark" loading={busy}>Yozish</Button></>}>
      <form id="debt-form" onSubmit={submit} className="space-y-4">
        <Field label="Summa, so'm" htmlFor="d-amount"><Input id="d-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="100 000" /></Field>
        <Field label="Qaytarish muddati" htmlFor="d-due"><Input id="d-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        <Field label="Izoh" htmlFor="d-note"><Input id="d-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nima uchun" /></Field>
        <p className="text-xs text-slate-500">Kassadagi nasiya savdolar avtomatik yoziladi. Bu forma qo'lda qarz kiritish uchun.</p>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
      </form>
    </Modal>
  )
}

export function PaymentModal({ open, customer, onClose, onSaved }: { open: boolean; customer: CustomerWithBalance; onClose(): void; onSaved(): void }) {
  const toast = useToast()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<'cash' | 'card'>('cash')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestId = useRef(newId())
  useEffect(() => {
    if (open) {
      setAmount(String(customer.balance))
      setMethod('cash')
      setNote('')
      setError(null)
      requestId.current = newId()
    }
  }, [open, customer.balance])
  const a = parseMoney(amount)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!(a > 0)) return setError('Summani kiriting')
    if (toTiyin(a) > toTiyin(customer.balance)) return setError(`To'lov qarzdan katta bo'lishi mumkin emas (${formatUZS(customer.balance)})`)
    setBusy(true)
    setError(null)
    try {
      await api.customers.pay({ customerId: customer.id, requestId: requestId.current, amount: a, method, note: note.trim() || null })
      toast.success(`${formatUZS(a)} qabul qilindi`)
      onSaved()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="To'lov qabul qilish" description={`${customer.name} · qarz ${formatUZS(customer.balance)}`} size="sm" footer={<><Button variant="secondary" onClick={onClose}>Bekor qilish</Button><Button type="submit" form="pay-form" loading={busy}>Qabul qilish</Button></>}>
      <form id="pay-form" onSubmit={submit} className="space-y-4">
        <Field label="Summa, so'm" htmlFor="pm-amount" hint={a > 0 && toTiyin(a) < toTiyin(customer.balance) ? `Qisman to'lov. Qoladi: ${formatUZS(customer.balance - a)}` : undefined}>
          <Input id="pm-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
        </Field>
        <div className="flex flex-wrap gap-2">
          {[0.25, 0.5, 1].map((k) => (
            <button key={k} type="button" onClick={() => setAmount(String(Math.round(customer.balance * k)))} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200">
              {k === 1 ? "To'liq" : `${k * 100}%`}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(['cash', 'card'] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMethod(m)} className={cn('h-11 rounded-xl text-sm font-semibold ring-1 transition', method === m ? 'bg-navy-900 text-white ring-navy-900' : 'ring-slate-200 hover:ring-slate-300')}>
              {m === 'cash' ? 'Naqd' : 'Karta'}
            </button>
          ))}
        </div>
        <Field label="Izoh" htmlFor="pm-note"><Input id="pm-note" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
      </form>
    </Modal>
  )
}
