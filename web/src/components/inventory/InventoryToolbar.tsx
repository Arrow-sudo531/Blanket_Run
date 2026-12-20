import type { ReactNode } from 'react'
import { ModuleToolbar } from '@/components/common/ModuleToolbar'
import { INVENTORY_TABS } from '@/components/layout/navigation'

export const InventoryToolbar = ({ action }: { action?: ReactNode }) => (
  <ModuleToolbar label="Inventory" tabs={INVENTORY_TABS} action={action} />
)
