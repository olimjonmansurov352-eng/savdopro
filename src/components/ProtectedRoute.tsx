import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { Button } from './ui/Button'
import { Spinner } from './ui/States'

export function ProtectedRoute() {
  const { user, store, loading, storeError, signOut, refreshStore } = useAuth()
  const location = useLocation()
  if (loading) return <div className="grid min-h-screen place-items-center"><Spinner /></div>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (!store && !storeError) return <div className="grid min-h-screen place-items-center"><Spinner /></div>
  if (!store) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="card max-w-md p-8 text-center">
          <h1 className="text-lg font-semibold">Do'kon yuklanmadi</h1>
          <p className="mt-2 text-sm text-slate-500">{storeError ?? 'Yuklanmoqda…'}</p>
          <div className="mt-6 flex justify-center gap-2">
            <Button variant="secondary" onClick={() => void signOut()}>Chiqish</Button>
            <Button onClick={() => void refreshStore()}>Qayta urinish</Button>
          </div>
        </div>
      </div>
    )
  }
  return <Outlet />
}

export function GuestRoute() {
  const { user, loading } = useAuth()
  if (loading) return <div className="grid min-h-screen place-items-center"><Spinner /></div>
  if (user) return <Navigate to="/" replace />
  return <Outlet />
}
