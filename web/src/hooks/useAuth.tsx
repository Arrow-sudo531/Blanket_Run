import { useQueryClient } from '@tanstack/react-query'
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ApiError, apiClient, setUnauthorizedHandler } from '@/services/apiClient'
import { getAuthService } from '@/services/auth'
import type { AuthService, SignInResult } from '@/services/auth/types'
import type { Me } from '@/types/api'

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: Me }
  /** Signed in without any access yet: somebody who can apply for a shelter account. */
  | { status: 'applicant' }
  /** Signed in, but not allowed to use WarmMesh. */
  | { status: 'denied'; message: string }
  | { status: 'error'; message: string }

interface AuthContextValue {
  state: AuthState
  signIn: (email: string, password: string) => Promise<SignInResult>
  completeNewPassword: (password: string) => Promise<void>
  signUp: AuthService['signUp']
  confirmEmail: AuthService['confirmEmail']
  resendCode: AuthService['resendCode']
  signOut: () => Promise<void>
  retry: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const loadUser = async (): Promise<AuthState> => ({ status: 'signedIn', user: (await apiClient.get<Me>('/me')).data })

/** Works out who is signed in. The role comes from the API, never from the browser. */
async function loadState(): Promise<AuthState> {
  try {
    const auth = await getAuthService()
    if (!(await auth.getAccessToken())) return { status: 'signedOut' }
    try {
      return await loadUser()
    } catch (error) {
      if (!(error instanceof ApiError && error.code === 'FORBIDDEN')) throw error
      // The role may have been granted after this token was issued.
      await auth.getAccessToken(true)
      return await loadUser()
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { status: 'signedOut' }
    if (error instanceof ApiError && error.code === 'NOT_PROVISIONED') return { status: 'applicant' }
    if (error instanceof ApiError && error.status === 403) return { status: 'denied', message: error.message }
    return { status: 'error', message: error instanceof Error ? error.message : 'Sign-in could not be checked.' }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const queryClient = useQueryClient()

  const retry = useCallback(async () => setState(await loadState()), [])

  const signOut = useCallback(async () => {
    try {
      await (await getAuthService()).signOut()
    } finally {
      queryClient.clear()
      setState({ status: 'signedOut' })
    }
  }, [queryClient])

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut())
    void retry()
  }, [retry, signOut])

  const value = useMemo<AuthContextValue>(
    () => ({
      state,
      retry,
      signOut,
      signIn: async (email, password) => {
        const result = await (await getAuthService()).signIn(email, password)
        if (result === 'signedIn') await retry()
        return result
      },
      completeNewPassword: async (password) => {
        await (await getAuthService()).completeNewPassword(password)
        await retry()
      },
      signUp: async (...details) => (await getAuthService()).signUp(...details),
      confirmEmail: async (...details) => (await getAuthService()).confirmEmail(...details),
      resendCode: async (email) => (await getAuthService()).resendCode(email),
    }),
    [state, retry, signOut],
  )
  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth(): AuthContextValue {
  const value = use(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
