import { useLocation } from 'react-router'
import { useAuth } from './useAuth'

/** Where the shared shelter pages link to, which depends on the portal they are shown in. */
export function usePortal() {
  const admin = useLocation().pathname.startsWith('/admin')
  return {
    admin,
    requests: admin ? '/admin/shelters/requests' : '/shelter/requests',
    receipts: admin ? '/admin/verification/receipts' : '/shelter/delivery-receipts',
    shelter: (shelterId: string) => (admin ? `/admin/shelters/${shelterId}` : '/shelter/profile'),
  }
}

/** The shelter of the signed-in manager. RequireShelter makes sure that there is one. */
export function useOwnShelterId(): string {
  const { state } = useAuth()
  return (state.status === 'signedIn' && state.user.shelterId) || ''
}
