import { ExternalLink, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Detail, DetailList } from '@/components/common/Detail'
import { FormError } from '@/components/common/Field'
import { ErrorState, RowSkeletons } from '@/components/common/States'
import { ActiveIndicator, StockStatus } from '@/components/common/StatusIndicator'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { useCentreInventory, useUpdateCentre } from '@/features/inventory/queries'
import type { Centre } from '@/types/api'
import { formatDateTime, formatNumber } from '@/utils/format'

interface CentreDetailsProps {
  /** The panel is open while this is set. */
  centre: Centre | undefined
  onClose: () => void
  onEdit: () => void
}

export function CentreDetails({ centre, onClose, onEdit }: CentreDetailsProps) {
  return (
    <Sheet open={centre !== undefined} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-md">
        {centre && (
          <>
            <SheetHeader className="border-b pr-12">
              <SheetTitle>{centre.name}</SheetTitle>
              <SheetDescription asChild>
                <div>
                  <ActiveIndicator status={centre.status} />
                </div>
              </SheetDescription>
            </SheetHeader>
            <div className="grid gap-6 p-4">
              <DetailList>
                <Detail term="Centre ID">
                  <span className="font-mono text-xs">{centre.centreId}</span>
                </Detail>
                <Detail term="Address">{centre.address}</Detail>
                <Detail term="Coordinates">
                  <a
                    className="inline-flex items-center gap-1 tabular-nums underline underline-offset-2 hover:text-primary"
                    href={`https://www.openstreetmap.org/?mlat=${centre.latitude}&mlon=${centre.longitude}#map=15/${centre.latitude}/${centre.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {centre.latitude}, {centre.longitude}
                    <ExternalLink className="size-3" aria-label="Opens OpenStreetMap" />
                  </a>
                </Detail>
                <Detail term="Coordinator">{centre.coordinatorName}</Detail>
                <Detail term="Contact">{centre.contactNumber}</Detail>
                <Detail term="Pickup hours">
                  {centre.pickupHours.open} to {centre.pickupHours.close}
                </Detail>
                <Detail term="Registered">{formatDateTime(centre.createdAt)}</Detail>
              </DetailList>
              <CentreStock centreId={centre.centreId} />
              <StatusControl key={centre.centreId} centre={centre} onEdit={onEdit} />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function CentreStock({ centreId }: { centreId: string }) {
  const { data, error, refetch } = useCentreInventory(centreId)
  return (
    <section aria-label="Current stock">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="font-semibold">Current stock</h3>
        <span className="flex gap-3 text-xs">
          <Link className="underline underline-offset-2 hover:text-primary" to={`/admin/inventory?centre=${centreId}`}>
            View stock
          </Link>
          <Link className="underline underline-offset-2 hover:text-primary" to={`/admin/inventory/donations?centre=${centreId}`}>
            View donations
          </Link>
        </span>
      </div>
      <div className="rounded-md border">
        {error && !data ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : !data ? (
          <RowSkeletons count={3} />
        ) : data.items.length === 0 ? (
          <p className="p-4 text-muted-foreground">Nothing has been received here yet.</p>
        ) : (
          <ul className="divide-y">
            {data.items.map((item) => (
              <li key={item.itemType} className="flex items-center justify-between gap-3 px-3 py-2">
                {ITEM_LABELS[item.itemType]}
                <span className="flex items-center gap-3">
                  <StockStatus available={item.available} />
                  <span className="min-w-12 text-right font-medium tabular-nums">{formatNumber(item.available)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function StatusControl({ centre, onEdit }: { centre: Centre; onEdit: () => void }) {
  const update = useUpdateCentre()
  const [confirming, setConfirming] = useState(false)
  const active = centre.status === 'ACTIVE'

  const setStatus = () =>
    update.mutate(
      { centreId: centre.centreId, body: { status: active ? 'INACTIVE' : 'ACTIVE', version: centre.version } },
      {
        onSuccess: (saved) => toast.success(active ? 'Centre deactivated' : 'Centre activated', { description: saved.name }),
        onSettled: () => setConfirming(false),
      },
    )

  return (
    <div className="grid gap-3 border-t pt-4">
      <FormError message={update.error?.message ?? null} />
      {confirming ? (
        <div className="grid gap-3">
          <p>
            {centre.name} will stop accepting donations. Its stock and records stay, and you can activate it again at any time.
          </p>
          <div className="flex gap-2">
            <Button variant="destructive" onClick={setStatus} disabled={update.isPending}>
              Deactivate
            </Button>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={update.isPending}>
              Keep active
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button variant="outline" onClick={onEdit}>
            <Pencil />
            Edit details
          </Button>
          <Button variant="outline" onClick={active ? () => setConfirming(true) : setStatus} disabled={update.isPending}>
            {active ? 'Deactivate centre' : 'Activate centre'}
          </Button>
        </div>
      )}
    </div>
  )
}
