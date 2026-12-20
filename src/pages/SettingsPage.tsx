import { Database, Store as StoreIcon, Tags, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import { PageHeader } from '../components/ui/PageHeader'
import { useAsync } from '../hooks/useAsync'
import { useAuth, useStore } from '../hooks/useAuth'
import { useToast } from '../hooks/ToastContext'
import { api } from '../services'
import { errorMessage } from '../utils/errors'

export function SettingsPage() {
  const store = useStore()
  const { user, refreshStore } = useAuth()
  const toast = useToast()
  const [name, setName] = useState(store.name)
  const [address, setAddress] = useState(store.address ?? '')
  const [busy, setBusy] = useState(false)
  const [newCat, setNewCat] = useState('')
  const cats = useAsync(() => api.categories.list(store.id), [store.id])

  useEffect(() => {
    setName(store.name)
    setAddress(store.address ?? '')
  }, [store])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return toast.error("Do'kon nomini kiriting")
    setBusy(true)
    try {
      await api.stores.update(store.id, { name: name.trim(), address: address.trim() || null })
      await refreshStore()
      toast.success('Saqlandi')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const addCat = async (e: FormEvent) => {
    e.preventDefault()
    if (!newCat.trim()) return
    try {
      await api.categories.create(store.id, newCat)
      setNewCat('')
      void cats.reload()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div>
      <PageHeader title="Sozlamalar" subtitle="Do'kon ma'lumotlari va toifalar" />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <h2 className="flex items-center gap-2 font-semibold"><StoreIcon className="size-5 text-brand-600" /> Do'kon</h2>
          <form onSubmit={save} className="mt-5 space-y-4">
            <Field label="Do'kon nomi" htmlFor="s-name"><Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} disabled={store.role === 'cashier'} /></Field>
            <Field label="Manzil" htmlFor="s-address"><Input id="s-address" value={address} onChange={(e) => setAddress(e.target.value)} disabled={store.role === 'cashier'} /></Field>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
              Valyuta: <Badge tone="navy">UZS — so'm</Badge> · Rolingiz: <Badge tone="green">{store.role === 'owner' ? 'Egasi' : store.role === 'manager' ? 'Menejer' : 'Kassir'}</Badge>
            </div>
            <p className="text-sm text-slate-500">Hisob: {user?.email}</p>
            {store.role !== 'cashier' && <Button type="submit" loading={busy}>Saqlash</Button>}
          </form>
        </section>

        <section className="card p-6">
          <h2 className="flex items-center gap-2 font-semibold"><Tags className="size-5 text-brand-600" /> Mahsulot toifalari</h2>
          <form onSubmit={addCat} className="mt-5 flex gap-2">
            <Input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Yangi toifa" aria-label="Yangi toifa" />
            <Button type="submit" variant="dark">Qo'shish</Button>
          </form>
          <ul className="mt-4 divide-y divide-slate-100">
            {cats.data?.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                {c.name}
                <button
                  onClick={async () => {
                    try {
                      await api.categories.remove(c.id)
                      void cats.reload()
                    } catch (err) {
                      toast.error(errorMessage(err))
                    }
                  }}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label={`${c.name} toifasini o'chirish`}
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">Toifa o'chirilsa, undagi mahsulotlar "Toifasiz" bo'lib qoladi.</p>
        </section>

        <section className="card p-6 lg:col-span-2">
          <h2 className="flex items-center gap-2 font-semibold"><Database className="size-5 text-brand-600" /> Ma'lumotlar bazasi</h2>
          {api.mode === 'demo' ? (
            <p className="mt-3 text-sm text-slate-600">
              Hozir <b>demo rejim</b> ishlayapti: ma'lumotlar faqat brauzer xotirasida va sahifa yangilanganda yo'qoladi. Doimiy saqlash uchun
              <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs">.env</code> fayliga <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">VITE_SUPABASE_URL</code> va{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">VITE_SUPABASE_ANON_KEY</code> qiymatlarini yozing (README'ga qarang).
            </p>
          ) : (
            <p className="mt-3 text-sm text-slate-600">Supabase ulangan. Barcha ma'lumotlar PostgreSQL'da, Row Level Security bilan himoyalangan holda saqlanadi.</p>
          )}
        </section>
      </div>
    </div>
  )
}
