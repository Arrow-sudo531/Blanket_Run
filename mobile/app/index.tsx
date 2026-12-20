import { usePathname, useRouter, type Href } from 'expo-router'
import { useEffect } from 'react'
import { useAuth, type AuthState } from '@/features/auth/AuthProvider'

/** Where everybody lands whose screen does not exist for them, such as after signing out. */
export default function Index() {
  const { state } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const target = startOf(state)
  useEffect(() => {
    // Shown while the navigator is still replacing its screens, when it would lose this. The path tells when it is done.
    if (target && pathname === '/') router.replace(target)
  }, [target, pathname, router])
  return null
}

function startOf(state: AuthState): Href | null {
  switch (state.status) {
    case 'signedOut':
      return '/login'
    case 'applicant':
      return state.application.volunteer ? '/onboarding/approval' : '/onboarding/profile'
    case 'paused':
      return '/onboarding/approval'
    case 'volunteer':
      return '/(tabs)'
    default:
      return null
  }
}
