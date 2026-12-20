import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '../services'
import type { AuthUser, Store } from '../types'
import { errorMessage } from '../utils/errors'
import { AuthContext, type AuthState } from './AuthContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [store, setStore] = useState<Store | null>(null)
  const [loading, setLoading] = useState(true)
  const [storeError, setStoreError] = useState<string | null>(null)

  const loadStore = useCallback(async (u: AuthUser | null) => {
    if (!u) {
      setStore(null)
      return
    }
    try {
      // The signup trigger creates the store; retry briefly in case it is not visible yet.
      let s: Store | null = null
      for (let i = 0; i < 3 && !s; i++) {
        s = await api.stores.current()
        if (!s) await new Promise((r) => setTimeout(r, 600))
      }
      setStore(s)
      setStoreError(s ? null : "Do'kon topilmadi. Ma'lumotlar bazasi migratsiyasi bajarilganini tekshiring.")
    } catch (e) {
      setStoreError(errorMessage(e))
    }
  }, [])

  useEffect(() => {
    let alive = true
    api.auth
      .getUser()
      .then(async (u) => {
        if (!alive) return
        setUser(u)
        await loadStore(u)
      })
      .catch((e) => setStoreError(errorMessage(e)))
      .finally(() => alive && setLoading(false))
    const off = api.auth.onChange((u) => {
      setUser((prev) => {
        if (prev?.id !== u?.id) void loadStore(u)
        return u
      })
    })
    return () => {
      alive = false
      off()
    }
  }, [loadStore])

  const value = useMemo<AuthState>(
    () => ({
      user,
      store,
      loading,
      storeError,
      signOut: async () => {
        await api.auth.signOut()
        setUser(null)
        setStore(null)
      },
      refreshStore: () => loadStore(user),
    }),
    [user, store, loading, storeError, loadStore],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
