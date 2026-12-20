import { useCallback } from 'react'
import { AuditHistory } from '@/components/audit/AuditHistory'
import { InventoryToolbar } from '@/components/inventory/InventoryToolbar'
import { INVENTORY_ACTIONS } from '@/features/audit/labels'
import { useAuditEvents, useCentres } from '@/features/inventory/queries'

export default function AuditPage() {
  const { data: centres } = useCentres()
  const centreName = useCallback((id: string) => centres?.find((centre) => centre.centreId === id)?.name ?? id, [centres])
  return (
    <>
      <InventoryToolbar />
      <AuditHistory
        label="Audit history"
        actions={INVENTORY_ACTIONS}
        useEvents={useAuditEvents}
        centreName={centreName}
        csvName="audit"
        empty="Donations, stock adjustments and centre changes are recorded here."
      />
    </>
  )
}
