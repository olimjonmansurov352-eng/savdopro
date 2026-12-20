import { Package, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ProductFormModal } from '../components/ProductFormModal'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { Input, Select } from '../components/ui/Field'
import { PageHeader } from '../components/ui/PageHeader'
import { EmptyState, ErrorState, Spinner } from '../components/ui/States'
import { useAsync } from '../hooks/useAsync'
import { useStore } from '../hooks/useAuth'
import { useToast } from '../hooks/ToastContext'
import { api } from '../services'
import type { Product } from '../types'
import { isLowStock } from '../utils/analytics'
import { errorMessage } from '../utils/errors'
import { formatQty, formatUZS } from '../utils/money'

type StockFilter = '' | 'low' | 'out'

export function ProductsPage() {
  const store = useStore()
  const toast = useToast()
  const { data, loading, error, reload, setData } = useAsync(
    async () => {
      const [products, categories] = await Promise.all([api.products.list(store.id), api.categories.list(store.id)])
      return { products, categories }
    },
    [store.id],
  )
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [stock, setStock] = useState<StockFilter>('')
  const [editing, setEditing] = useState<Product | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<Product | null>(null)

  const catName = useMemo(() => new Map(data?.categories.map((c) => [c.id, c.name]) ?? []), [data])
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (data?.products ?? []).filter(
      (p) =>
        (!cat || (cat === 'none' ? !p.category_id : p.category_id === cat)) &&
        (!stock || (stock === 'out' ? p.stock_quantity <= 0 : isLowStock(p))) &&
        (!needle || p.name.toLowerCase().includes(needle) || (p.barcode ?? '').includes(needle)),
    )
  }, [data, q, cat, stock])

  if (error) return <ErrorState message={error} onRetry={reload} />

  const openNew = () => {
    setEditing(null)
    setFormOpen(true)
  }

  return (
    <div>
      <PageHeader
        title="Mahsulotlar"
        subtitle={data ? `${data.products.length} ta mahsulot · ${data.categories.length} ta toifa` : undefined}
        actions={<Button icon={<Plus className="size-4" />} onClick={openNew}>Mahsulot qo'shish</Button>}
      />

      <div className="card mb-4 flex flex-col gap-3 p-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nomi yoki shtrix-kod bo'yicha qidirish" className="pl-10" aria-label="Qidirish" />
        </div>
        <Select value={cat} onChange={(e) => setCat(e.target.value)} className="sm:w-52" aria-label="Toifa">
          <option value="">Barcha toifalar</option>
          {data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          <option value="none">Toifasiz</option>
        </Select>
        <Select value={stock} onChange={(e) => setStock(e.target.value as StockFilter)} className="sm:w-44" aria-label="Qoldiq">
          <option value="">Barcha qoldiqlar</option>
          <option value="low">Kam qolgan</option>
          <option value="out">Tugagan</option>
        </Select>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <Spinner />
        ) : list.length === 0 ? (
          <EmptyState
            icon={Package}
            title={data?.products.length ? 'Hech narsa topilmadi' : "Hali mahsulot yo'q"}
            text={data?.products.length ? "Qidiruv yoki filtrni o'zgartirib ko'ring." : "Birinchi mahsulotingizni qo'shing va savdoni boshlang."}
            action={!data?.products.length && <Button icon={<Plus className="size-4" />} onClick={openNew}>Mahsulot qo'shish</Button>}
          />
        ) : (
          <>
            {/* desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full">
                <thead className="bg-slate-50/80">
                  <tr>
                    <th className="table-head">Mahsulot</th>
                    <th className="table-head">Toifa</th>
                    <th className="table-head text-right">Tannarx</th>
                    <th className="table-head text-right">Sotish narxi</th>
                    <th className="table-head text-right">Qoldiq</th>
                    <th className="table-head w-28" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((p) => (
                    <tr key={p.id} className="group transition hover:bg-slate-50/60">
                      <td className="table-cell">
                        <p className="font-medium text-slate-900">{p.name}</p>
                        {p.barcode && <p className="num text-xs text-slate-400">{p.barcode}</p>}
                      </td>
                      <td className="table-cell text-slate-500">{p.category_id ? catName.get(p.category_id) ?? '—' : '—'}</td>
                      <td className="table-cell num text-right text-slate-500">{formatUZS(p.purchase_price, { currency: false })}</td>
                      <td className="table-cell num text-right font-semibold">{formatUZS(p.selling_price, { currency: false })}</td>
                      <td className="table-cell text-right">
                        <Badge tone={p.stock_quantity <= 0 ? 'red' : isLowStock(p) ? 'amber' : 'green'}>
                          {formatQty(p.stock_quantity)} {p.unit}
                        </Badge>
                      </td>
                      <td className="table-cell">
                        <div className="flex justify-end gap-1 opacity-70 transition group-hover:opacity-100">
                          <button onClick={() => { setEditing(p); setFormOpen(true) }} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Tahrirlash"><Pencil className="size-4" /></button>
                          <button onClick={() => setDeleting(p)} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600" aria-label="O'chirish"><Trash2 className="size-4" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* mobile cards */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {list.map((p) => (
                <li key={p.id} className="flex items-center gap-3 p-4">
                  <button className="min-w-0 flex-1 text-left" onClick={() => { setEditing(p); setFormOpen(true) }}>
                    <p className="truncate font-medium text-slate-900">{p.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {p.category_id ? catName.get(p.category_id) : 'Toifasiz'} · tannarx {formatUZS(p.purchase_price)}
                    </p>
                    <p className="num mt-1 font-semibold">{formatUZS(p.selling_price)}</p>
                  </button>
                  <div className="flex flex-col items-end gap-2">
                    <Badge tone={p.stock_quantity <= 0 ? 'red' : isLowStock(p) ? 'amber' : 'green'}>{formatQty(p.stock_quantity)} {p.unit}</Badge>
                    <button onClick={() => setDeleting(p)} className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600" aria-label="O'chirish"><Trash2 className="size-4" /></button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <ProductFormModal
        open={formOpen}
        storeId={store.id}
        product={editing}
        categories={data?.categories ?? []}
        onClose={() => setFormOpen(false)}
        onSaved={() => void reload()}
        onCategoryCreated={(c) => setData((d) => (d ? { ...d, categories: [...d.categories, c].sort((a, b) => a.name.localeCompare(b.name)) } : d))}
      />
      <ConfirmDialog
        open={!!deleting}
        title="Mahsulotni o'chirish"
        message={`"${deleting?.name}" ro'yxatdan o'chiriladi. Sotuvlar tarixida qatnashgan bo'lsa, u arxivlanadi va hisobotlarda saqlanib qoladi.`}
        confirmText="O'chirish"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          try {
            await api.products.remove(deleting!.id)
            toast.success("Mahsulot o'chirildi")
            void reload()
          } catch (e) {
            toast.error(errorMessage(e))
          }
        }}
      />
    </div>
  )
}
