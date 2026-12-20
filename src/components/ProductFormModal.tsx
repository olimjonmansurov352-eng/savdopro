import { Plus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useToast } from '../hooks/ToastContext'
import { api } from '../services'
import type { Category, Product, ProductInput } from '../types'
import { errorMessage } from '../utils/errors'
import { UNITS } from '../utils/labels'
import { formatUZS, parseMoney, parseQty, subMoney } from '../utils/money'
import { Button } from './ui/Button'
import { Field, Input, Select } from './ui/Field'
import { Modal } from './ui/Modal'

interface Props {
  open: boolean
  storeId: string
  product?: Product | null
  categories: Category[]
  onClose(): void
  onSaved(p: Product): void
  onCategoryCreated(c: Category): void
}

const empty = { name: '', category_id: '', barcode: '', unit: 'dona', purchase_price: '', selling_price: '', stock_quantity: '', min_stock: '5' }

export function ProductFormModal({ open, storeId, product, categories, onClose, onSaved, onCategoryCreated }: Props) {
  const toast = useToast()
  const [f, setF] = useState(empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [newCat, setNewCat] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setNewCat(null)
    setF(
      product
        ? {
            name: product.name, category_id: product.category_id ?? '', barcode: product.barcode ?? '', unit: product.unit,
            purchase_price: String(product.purchase_price), selling_price: String(product.selling_price),
            stock_quantity: String(product.stock_quantity), min_stock: String(product.min_stock),
          }
        : empty,
    )
  }, [open, product])

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }))
  const buy = parseMoney(f.purchase_price)
  const sell = parseMoney(f.selling_price)
  const margin = subMoney(sell, buy)

  const addCategory = async () => {
    if (!newCat?.trim()) return
    try {
      const c = await api.categories.create(storeId, newCat)
      onCategoryCreated(c)
      setF((x) => ({ ...x, category_id: c.id }))
      setNewCat(null)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!f.name.trim()) return setError('Mahsulot nomini kiriting')
    if (sell <= 0) return setError("Sotish narxini kiriting")
    const stock = parseQty(f.stock_quantity)
    if (stock < 0) return setError("Qoldiq manfiy bo'lishi mumkin emas")
    const input: ProductInput = {
      name: f.name.trim(),
      category_id: f.category_id || null,
      barcode: f.barcode.trim() || null,
      unit: f.unit,
      purchase_price: buy,
      selling_price: sell,
      min_stock: Math.max(parseQty(f.min_stock), 0),
      ...(product ? {} : { stock_quantity: stock }),
    }
    setBusy(true)
    try {
      const saved = product ? await api.products.update(product.id, input) : await api.products.create(storeId, input)
      toast.success(product ? 'Mahsulot yangilandi' : "Mahsulot qo'shildi")
      onSaved(saved)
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
      title={product ? 'Mahsulotni tahrirlash' : "Yangi mahsulot qo'shish"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Bekor qilish</Button>
          <Button type="submit" form="product-form" loading={busy}>Saqlash</Button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Mahsulot nomi" className="sm:col-span-2" htmlFor="p-name">
          <Input id="p-name" value={f.name} onChange={set('name')} placeholder="Masalan, Coca-Cola 1,5 l" required />
        </Field>
        <Field label="Toifa" htmlFor="p-cat">
          {newCat === null ? (
            <div className="flex gap-2">
              <Select id="p-cat" value={f.category_id} onChange={set('category_id')}>
                <option value="">Toifasiz</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <Button variant="secondary" className="w-11 px-0" onClick={() => setNewCat('')} aria-label="Yangi toifa" title="Yangi toifa">
                <Plus className="size-4" />
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Input autoFocus value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Yangi toifa nomi" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void addCategory() } }} />
              <Button variant="dark" onClick={addCategory}>Qo'shish</Button>
            </div>
          )}
        </Field>
        <Field label="Shtrix-kod" hint="Skaner bilan o'qitish mumkin" htmlFor="p-code">
          <Input id="p-code" value={f.barcode} onChange={set('barcode')} inputMode="numeric" placeholder="4780000000011" />
        </Field>
        <Field label="Kelish narxi (tannarx), so'm" htmlFor="p-buy">
          <Input id="p-buy" value={f.purchase_price} onChange={set('purchase_price')} inputMode="decimal" placeholder="10 500" />
        </Field>
        <Field
          label="Sotish narxi, so'm"
          htmlFor="p-sell"
          hint={sell > 0 ? <span className={margin < 0 ? 'text-rose-600' : 'text-emerald-700'}>Ustama: {formatUZS(margin)}{buy > 0 ? ` (${Math.round((margin / buy) * 100)}%)` : ''}</span> : undefined}
        >
          <Input id="p-sell" value={f.selling_price} onChange={set('selling_price')} inputMode="decimal" placeholder="14 000" required />
        </Field>
        <Field label="O'lchov birligi" htmlFor="p-unit">
          <Select id="p-unit" value={f.unit} onChange={set('unit')}>
            {UNITS.map((u) => <option key={u}>{u}</option>)}
          </Select>
        </Field>
        <Field label="Minimal qoldiq (ogohlantirish)" htmlFor="p-min">
          <Input id="p-min" value={f.min_stock} onChange={set('min_stock')} inputMode="decimal" />
        </Field>
        <Field
          label={product ? 'Joriy qoldiq' : "Boshlang'ich qoldiq"}
          className="sm:col-span-2"
          htmlFor="p-stock"
          hint={product ? "Qoldiqni o'zgartirish uchun Ombor bo'limidagi kirim/chiqim operatsiyasidan foydalaning." : 'Kirim sifatida ombor tarixiga yoziladi.'}
        >
          <Input id="p-stock" value={f.stock_quantity} onChange={set('stock_quantity')} inputMode="decimal" disabled={!!product} placeholder="0" />
        </Field>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 sm:col-span-2" role="alert">{error}</p>}
      </form>
    </Modal>
  )
}
