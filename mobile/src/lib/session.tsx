import * as SecureStore from 'expo-secure-store'
import { createContext, PropsWithChildren, useContext, useEffect, useState } from 'react'
import { api, AuthResponse, User } from './api'
import { disablePushNotifications } from './notifications'

type SessionValue = {
  user: User | null
  token: string | null
  loading: boolean
  signIn: (username: string, password: string) => Promise<void>
  verify: (username: string, code: string) => Promise<void>
  updateProfile: (updates: Partial<Pick<User, 'first_name' | 'last_name' | 'email' | 'phone' | 'location' | 'date_of_birth' | 'gender'>>) => Promise<void>
  signOut: () => Promise<void>
}

const SessionContext = createContext<SessionValue | null>(null)
const TOKEN_KEY = 'smartcare.auth-token'
const MEMORIAL_SCREEN_MIN_DURATION_MS = 3000

export function SessionProvider({ children }: PropsWithChildren) {
  const [token, setToken] = useState<string | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const startedAt = Date.now()
    void (async () => {
      try {
        const savedToken = await SecureStore.getItemAsync(TOKEN_KEY)
        if (!savedToken) return
        const currentUser = await api<User>('auth/me/', { token: savedToken })
        if (active) { setToken(savedToken); setUser(currentUser) }
      } catch {
        await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined)
      } finally {
        const remainingDuration = MEMORIAL_SCREEN_MIN_DURATION_MS - (Date.now() - startedAt)
        if (remainingDuration > 0) await new Promise((resolve) => setTimeout(resolve, remainingDuration))
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [])

  async function acceptSession(result: AuthResponse) {
    await SecureStore.setItemAsync(TOKEN_KEY, result.token)
    setToken(result.token)
    setUser(result.user)
  }

  async function signIn(username: string, password: string) {
    const result = await api<AuthResponse>('auth/login/', { method: 'POST', body: { username, password } })
    await acceptSession(result)
  }

  async function verify(username: string, code: string) {
    const result = await api<AuthResponse>('auth/verify-email/', { method: 'POST', body: { username, code } })
    await acceptSession(result)
  }

  async function updateProfile(updates: Partial<Pick<User, 'first_name' | 'last_name' | 'email' | 'phone' | 'location' | 'date_of_birth' | 'gender'>>) {
    if (!token) throw new Error('Please sign in again to update your profile.')
    const updatedUser = await api<User>('auth/me/', { method: 'PATCH', token, body: updates })
    setUser(updatedUser)
  }

  async function signOut() {
    if (token) {
      await disablePushNotifications(token).catch(() => console.warn('Could not unregister this device for push notifications.'))
      await api<null>('auth/logout/', { method: 'POST', token }).catch(() => null)
    }
    await SecureStore.deleteItemAsync(TOKEN_KEY)
    setToken(null)
    setUser(null)
  }

  const value = { user, token, loading, signIn, verify, updateProfile, signOut }
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession must be used inside SessionProvider.')
  return value
}
