import { Lock, Mail } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Field'
import { api } from '../services'
import { errorMessage } from '../utils/errors'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState(api.mode === 'demo' ? 'demo@savdopro.uz' : '')
  const [password, setPassword] = useState(api.mode === 'demo' ? 'demo123' : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.auth.signIn(email.trim(), password)
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && from !== '/login' ? from : '/', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Xush kelibsiz</h1>
      <p className="mt-1.5 text-sm text-slate-500">Hisobingizga kiring va savdoni davom ettiring.</p>
      {api.mode === 'demo' && (
        <div className="mt-5 rounded-xl bg-amber-50 p-3.5 text-sm text-amber-900 ring-1 ring-amber-200">
          Demo rejim yoqilgan: istalgan email va kamida 6 belgili parol bilan kirish mumkin.
        </div>
      )}
      <form onSubmit={submit} className="mt-7 space-y-4">
        <Field label="Email" htmlFor="email">
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10" placeholder="siz@misol.uz" />
          </div>
        </Field>
        <Field label="Parol" htmlFor="password">
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
            <Input id="password" type="password" autoComplete="current-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="pl-10" placeholder="••••••" />
          </div>
        </Field>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Kirish
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        Hisobingiz yo'qmi?{' '}
        <Link to="/register" className="font-semibold text-brand-700 hover:underline">
          Ro'yxatdan o'ting
        </Link>
      </p>
    </div>
  )
}
