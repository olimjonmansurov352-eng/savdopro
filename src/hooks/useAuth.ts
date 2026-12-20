import { useContext } from 'react'
import { AuthContext } from './AuthContext'

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

/** For pages under ProtectedRoute: the store is guaranteed to be loaded. */
export function useStore() {
  const { store } = useAuth()
  if (!store) throw new Error('Store not loaded')
  return store
}
