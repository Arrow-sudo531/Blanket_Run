import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'
import type { Role } from '@/types/api'

/** The portal each role works in. Roles without one cannot use the website yet. */
const HOME: Partial<Record<Role, string>> = { ADMIN: '/admin/dashboard', SHELTER: '/shelter/dashboard' }

/**
 * Keeps other roles out of a portal by sending them to their own. Without a role, it sends everybody
 * to their own. This is for usability: the API enforces who may do what.
 */
export function RequireRole({ role }: { role?: Role }) {
  const { state, signOut, retry } = useAuth()
  const location = useLocation()

  switch (state.status) {
    case 'loading':
      return (
        <div role="status" aria-label="Loading" className="grid min-h-dvh place-items-center">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      )
    case 'signedOut':
      return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
    case 'applicant':
      return <Navigate to="/apply" replace />
    case 'error':
      return (
        <Notice title="WarmMesh could not load" message={state.message}>
          <Button onClick={() => void retry()}>Try again</Button>
          <Button variant="outline" onClick={() => void signOut()}>Sign out</Button>
        </Notice>
      )
    case 'denied':
      return (
        <Notice title="No access" message={state.message}>
          <Button onClick={() => void signOut()}>Sign out</Button>
        </Notice>
      )
    case 'signedIn': {
      if (state.user.role === role) return <Outlet />
      const home = HOME[state.user.role]
      return home ? (
        <Navigate to={home} replace />
      ) : (
        <Notice title="No access" message="The website is for administrators and shelter managers. Your account has a different role.">
          <Button onClick={() => void signOut()}>Sign out</Button>
        </Notice>
      )
    }
  }
}

function Notice({ title, message, children }: { title: string; message: string; children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-md text-center">
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="mt-2 text-muted-foreground">{message}</p>
        <div className="mt-5 flex justify-center gap-2">{children}</div>
      </div>
    </main>
  )
}
