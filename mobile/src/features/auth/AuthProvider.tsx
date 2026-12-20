import { useQueryClient } from '@tanstack/react-query'
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { deliveryKeys } from '@/features/deliveries/keys'
import { unregisterDevice } from '@/features/notifications/push'
import { ApiError, apiClient, setUnauthorizedHandler } from '@/services/apiClient'
import { getAuthService } from '@/services/auth'
import type { AuthService, SignInResult } from '@/services/auth/types'
import { clearOffline, readOffline, writeOffline } from '@/services/offlineStore'
import type { Me, Volunteer, VolunteerApplicant } from '@/types/api'

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  /** Signed in without access: somebody who can apply, or whose application is being reviewed. */
  | { status: 'applicant'; application: VolunteerApplicant }
  /** Had access, and an administrator took it away. */
  | { status: 'paused'; volunteer: Volunteer }
  /** `verified` is false when the server could not be asked yet, so only stored data is shown. */
  | { status: 'volunteer'; userId: string; name: string; verified: boolean }
  /** Signed in with an account that is not a volunteer's. */
  | { status: 'denied'; message: string }
  | { status: 'error'; message: string }

interface AuthContextValue extends Omit<AuthService, 'signIn' | 'signOut' | 'getAccessToken'> {
  state: AuthState
  signIn: (email: string, password: string) => Promise<SignInResult>
  signOut: () => Promise<void>
  /** Asks the server again who this is. */
  reload: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

async function loadVolunteer(): Promise<AuthState> {
  const { data: user } = await apiClient.get<Me>('/me')
  if (user.role !== 'VOLUNTEER') {
    return {
      status: 'denied',
      message: 'This app is for volunteers. Administrators and shelter managers use the WarmMesh website.',
    }
  }
  const { data: volunteer } = await apiClient.get<Volunteer>('/volunteers/me')
  return volunteer.approvalStatus === 'APPROVED'
    ? { status: 'volunteer', userId: user.userId, name: user.name, verified: true }
    : { status: 'paused', volunteer }
}

/** Works out who is signed in. The role and the approval come from the server, never from the phone. */
export async function loadState(): Promise<AuthState> {
  try {
    const auth = await getAuthService()
    if (!(await auth.getAccessToken())) return { status: 'signedOut' }
    try {
      return await loadVolunteer()
    } catch (error) {
      if (!(error instanceof ApiError && error.code === 'FORBIDDEN')) throw error
      // The role may have been granted after this token was issued.
      await auth.getAccessToken(true)
      return await loadVolunteer()
    }
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) return { status: 'signedOut' }
      if (error.code === 'NOT_PROVISIONED') return loadApplication()
      if (error.status === 403) return { status: 'denied', message: error.message }
      if (!error.uncertain) return { status: 'error', message: error.message }
    }
    // Without a connection, the session that was accepted last can still read what is on the phone.
    const stored = await readOffline()
    return stored
      ? { status: 'volunteer', userId: stored.userId, name: stored.name, verified: false }
      : { status: 'error', message: 'WarmMesh could not reach the server. Check your connection and try again.' }
  }
}

async function loadApplication(): Promise<AuthState> {
  try {
    const { data } = await apiClient.get<VolunteerApplicant>('/volunteer-application')
    return { status: 'applicant', application: data }
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : 'Your application could not be loaded.' }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const queryClient = useQueryClient()

  const reload = useCallback(async () => {
    const next = await loadState()
    const stored = await readOffline()
    if (next.status === 'volunteer') {
      const own = stored?.userId === next.userId ? stored : null
      if (next.verified) {
        await writeOffline({ deliveries: [], syncedAt: 0, ...own, userId: next.userId, name: next.name })
      }
      if (own?.syncedAt && !queryClient.getQueryData(deliveryKeys.mine)) {
        queryClient.setQueryData(deliveryKeys.mine, { items: own.deliveries, partial: true }, { updatedAt: own.syncedAt })
      }
    } else if (next.status !== 'error') {
      await clearOffline()
    }
    setState((current) => {
      // A passing failure must not take somebody off the screen they are using.
      if (next.status === 'error' && (current.status === 'applicant' || current.status === 'paused')) return current
      return JSON.stringify(current) === JSON.stringify(next) ? current : next
    })
  }, [queryClient])

  const signOut = useCallback(
    async (sessionWorks = true) => {
      // This needs the session, so it goes first. A phone that is offline is forgotten by the server later.
      if (sessionWorks) await unregisterDevice()
      try {
        await (await getAuthService()).signOut()
      } catch {
        // The tokens are removed from the phone even if Cognito could not be told.
      } finally {
        await clearOffline()
        queryClient.clear()
        setState({ status: 'signedOut' })
      }
    },
    [queryClient],
  )

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut(false))
    void reload()
  }, [reload, signOut])

  const value = useMemo<AuthContextValue>(
    () => ({
      state,
      reload,
      signOut: () => signOut(),
      signIn: async (email, password) => {
        const result = await (await getAuthService()).signIn(email, password)
        if (result === 'signedIn') await reload()
        return result
      },
      completeNewPassword: async (password) => {
        await (await getAuthService()).completeNewPassword(password)
        await reload()
      },
      signUp: async (...details) => (await getAuthService()).signUp(...details),
      confirmEmail: async (...details) => (await getAuthService()).confirmEmail(...details),
      resendCode: async (email) => (await getAuthService()).resendCode(email),
      requestPasswordReset: async (email) => (await getAuthService()).requestPasswordReset(email),
      resetPassword: async (...details) => (await getAuthService()).resetPassword(...details),
    }),
    [state, reload, signOut],
  )
  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth(): AuthContextValue {
  const value = use(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
