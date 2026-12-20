import { CheckCircle2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import { api } from '../services'
import { errorMessage } from '../utils/errors'

export function RegisterPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', storeName: '', email: '', password: '', confirm: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (form.password.length < 6) return setError("Parol kamida 6 belgidan iborat bo'lishi kerak")
    if (form.password !== form.confirm) return setError('Parollar mos kelmadi')
    setBusy(true)
    try {
      const res = await api.auth.signUp({ email: form.email.trim(), password: form.password, fullName: form.fullName.trim(), storeName: form.storeName.trim() })
      if (res.needsConfirmation) setSentTo(form.email.trim())
      else navigate('/', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (sentTo) {
    return (
      <div className="text-center">
        <CheckCircle2 className="mx-auto size-12 text-brand-600" />
        <h1 className="mt-4 text-2xl font-bold">Pochtangizni tekshiring</h1>
        <p className="mt-2 text-sm text-slate-500">
          <b className="text-slate-700">{sentTo}</b> manziliga tasdiqlash havolasi yuborildi. Havolani bosganingizdan so'ng tizimga kiring.
        </p>
        <Link to="/login" className="mt-6 inline-block font-semibold text-brand-700 hover:underline">
          Kirish sahifasiga
        </Link>
      </div>
    )
  }

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Do'koningizni ro'yxatdan o'tkazing</h1>
      <p className="mt-1.5 text-sm text-slate-500">Bir daqiqada boshlang: do'kon, ombor va kassa darhol tayyor bo'ladi.</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <Field label="Ismingiz" htmlFor="fullName">
          <Input id="fullName" required autoComplete="name" value={form.fullName} onChange={set('fullName')} placeholder="Aziz Karimov" />
        </Field>
        <Field label="Do'kon nomi" htmlFor="storeName">
          <Input id="storeName" required value={form.storeName} onChange={set('storeName')} placeholder="Barakali do'kon" />
        </Field>
        <Field label="Email" htmlFor="remail">
          <Input id="remail" type="email" required autoComplete="email" value={form.email} onChange={set('email')} placeholder="siz@misol.uz" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Parol" htmlFor="rpass">
            <Input id="rpass" type="password" required minLength={6} autoComplete="new-password" value={form.password} onChange={set('password')} />
          </Field>
          <Field label="Parolni takrorlang" htmlFor="rpass2">
            <Input id="rpass2" type="password" required minLength={6} autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
          </Field>
        </div>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Ro'yxatdan o'tish
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        Hisobingiz bormi?{' '}
        <Link to="/login" className="font-semibold text-brand-700 hover:underline">
          Kirish
        </Link>
      </p>
    </div>
  )
}
