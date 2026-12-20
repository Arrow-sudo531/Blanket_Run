import { Link } from 'react-router'
import { Panel } from '@/components/common/Panel'
import type { PlannedModule } from '@/features/module'

interface ModulePlaceholderPageProps {
  module: PlannedModule
  /** Something that does work, to continue with. */
  available?: { label: string; path: string }
}

const INVENTORY = { label: 'Donation Inventory', path: '/admin/inventory' }

export function ModulePlaceholderPage({ module, available = INVENTORY }: ModulePlaceholderPageProps) {
  return (
    <Panel className="max-w-2xl p-6">
      <p className="text-xs font-medium text-primary">Coming soon</p>
      <h2 className="mt-1 text-lg font-semibold">{module.title} is planned for phase {module.phase}</h2>
      <p className="mt-3">{module.summary}</p>
      <p className="mt-2 text-muted-foreground">{module.buildsOn}</p>
      <p className="mt-5 border-t pt-4 text-muted-foreground">
        Nothing on this page works yet.{' '}
        <Link to={available.path} className="text-foreground underline underline-offset-2 hover:text-primary">
          {available.label}
        </Link>{' '}
        is available now.
      </p>
    </Panel>
  )
}
