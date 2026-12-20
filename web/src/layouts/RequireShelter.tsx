import { Outlet } from 'react-router'
import { Panel } from '@/components/common/Panel'
import { EmptyState } from '@/components/common/States'
import { useOwnShelterId } from '@/hooks/usePortal'

/** For pages about the manager's own shelter. */
export function RequireShelter() {
  return useOwnShelterId() ? (
    <Outlet />
  ) : (
    <Panel>
      <EmptyState title="No shelter is linked to your account">An administrator has to link your account to a shelter first.</EmptyState>
    </Panel>
  )
}
