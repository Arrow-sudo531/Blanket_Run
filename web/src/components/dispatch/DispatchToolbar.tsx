import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ModuleToolbar } from '@/components/common/ModuleToolbar'
import { DISPATCH_TABS } from '@/components/layout/navigation'
import { Button } from '@/components/ui/button'

export const DispatchToolbar = ({ action }: { action?: ReactNode }) => (
  <ModuleToolbar label="Dispatch" tabs={DISPATCH_TABS} action={action} />
)

export const NewOrderButton = () => (
  <Button asChild>
    <Link to="/admin/dispatch/create">
      <Plus />
      New delivery order
    </Link>
  </Button>
)
