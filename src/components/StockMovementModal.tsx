import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useToast } from '../hooks/ToastContext'
import { api } from '../services'
import type { Product } from '../types'
import { cn } from '../utils/cn'
import { errorMessage } from '../utils/errors'
import { formatQty, parseMoney, parseQty, roundQty } from '../utils/money'
import { Button } from './ui/Button'
import { Field, Input, Select } from './ui/Field'
import { Modal } from './ui/Modal'

interface Props {
  open: boolean
  products: Product[]
  initial?: { productId?: string; type?: 'in' | 'out' }
  onClose(): void
  onDone(): void
}

export function StockMovementModal({ open, products, initial, onClose, onDone }: Props) {
  const toast = useToast()
  const [type, setType] = useState<'in' | 'out'>('in')
  const [productId, setProductId] = useState('')
  const [qty, setQty] = useState('')
  const [cost, setCost] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setType(initial?.type ?? 'in')
    setProductId(initial?.productId ?? '')
    setQty('')
    setNote('')
    setError(null)
    const p = products.find((x) => x.id === initial?.productId)
    setCost(p ? String(p.purchase_price) : '')
  }, [open, initial, products])

  const product = products.find((p) => p.id === productId)
  const q = parseQty(qty)
  const after = product ? roundQty(type === 'in' ? product.stock_quantity + q : product.stock_quantity - q) : 0

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!product) return setError('Mahsulotni tanlang')
    if (!(q > 0)) return setError("Miqdor musbat bo'lishi kerak")
    if (type === 'out' && after < 0) return setError(`Omborda faqat ${formatQty(product.stock_quantity)} ${product.unit} bor`)
    setBusy(true)
    try {
      await api.inventory.adjust({
        productId: product.id,
        type,
        quantity: q,
        unitCost: type === 'in' && cost.trim() ? parseMoney(cost) : null,
        note: note.trim() || null,
      })
      toast.success(type === 'in' ? 'Kirim qayd etildi' : 'Chiqim qayd etildi')
      onDone()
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
      title="Ombor operatsiyasi"
      description="Qoldiq o'zgarishi ombor tarixiga yoziladi"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Bekor qilish</Button>
          <Button type="submit" form="stock-form" loading={busy}>Saqlash</Button>
        </>
      }
    >
      <form id="stock-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {([
            ['in', 'Kirim', 'Tovar keldi', ArrowDownToLine],
            ['out', 'Chiqim', 'Buzilgan, qaytarilgan, yo\u2018qolgan', ArrowUpFromLine],
          ] as const).map(([v, label, sub, Icon]) => (
            <button
              key={v}
              type="button"
              onClick={() => setType(v)}
              className={cn(
                'flex items-start gap-3 rounded-xl p-3 text-left ring-1 transition',
                type === v ? (v === 'in' ? 'bg-emerald-50 ring-2 ring-emerald-500' : 'bg-rose-50 ring-2 ring-rose-500') : 'ring-slate-200 hover:ring-slate-300',
              )}
            >
              <Icon className={cn('mt-0.5 size-5', v === 'in' ? 'text-emerald-600' : 'text-rose-600')} />
              <span>
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-xs text-slate-500">{sub}</span>
              </span>
            </button>
          ))}
        </div>
        <Field label="Mahsulot" htmlFor="sm-product">
          <Select
            id="sm-product"
            value={productId}
            onChange={(e) => {
              setProductId(e.target.value)
              const p = products.find((x) => x.id === e.target.value)
              if (p) setCost(String(p.purchase_price))
            }}
          >
            <option value="">Tanlang</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {formatQty(p.stock_quantity)} {p.unit}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={`Miqdor${product ? ` (${product.unit})` : ''}`}
            htmlFor="sm-qty"
            hint={product && q > 0 ? <span className={after < 0 ? 'font-semibold text-rose-600' : ''}>Yangi qoldiq: {formatQty(after)} {product.unit}</span> : undefined}
          >
            <Input id="sm-qty" value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" placeholder="0" />
          </Field>
          {type === 'in' && (
            <Field label="Kelish narxi, so'm" htmlFor="sm-cost" hint="Mahsulot tannarxi shu narxga yangilanadi">
              <Input id="sm-cost" value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" />
            </Field>
          )}
        </div>
        <Field label="Izoh" htmlFor="sm-note">
          <Input id="sm-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={type === 'in' ? "Yetkazib beruvchi, faktura raqami…" : 'Sabab…'} />
        </Field>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
      </form>
    </Modal>
  )
}
