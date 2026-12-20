import { createContext } from 'react'
import type { AuthUser, Store } from '../types'

export interface AuthState {
  user: AuthUser | null
  store: Store | null
  loading: boolean
  storeError: string | null
  signOut(): Promise<void>
  refreshStore(): Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)
