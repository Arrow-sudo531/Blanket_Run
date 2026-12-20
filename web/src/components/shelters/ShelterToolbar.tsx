import type { ReactNode } from 'react'
import { ModuleToolbar } from '@/components/common/ModuleToolbar'
import { SHELTER_TABS } from '@/components/layout/navigation'

export const ShelterToolbar = ({ action }: { action?: ReactNode }) => (
  <ModuleToolbar label="Shelter requests" tabs={SHELTER_TABS} action={action} />
)
