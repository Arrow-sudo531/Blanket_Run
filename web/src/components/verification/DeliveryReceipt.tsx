import { Printer } from 'lucide-react'
import { BrandMark } from '@/components/common/BrandMark'
import { Detail, DetailList } from '@/components/common/Detail'
import { Panel } from '@/components/common/Panel'
import { QueryContent } from '@/components/common/States'
import { DeliveryStatusIndicator } from '@/components/dispatch/indicators'
import { Button } from '@/components/ui/button'
import { supplies } from '@/features/dispatch/labels'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { useReceipt } from '@/features/verification/queries'
import type { DeliveryReceipt as Receipt } from '@/types/api'
import { formatDateTime, formatNumber } from '@/utils/format'

const Id = ({ children }: { children: string }) => <span className="font-mono text-xs">{children}</span>

/** The stored receipt. Only this part of the page is printed. */
export function DeliveryReceipt({ receipt: r }: { receipt: Receipt }) {
  return (
    <div className="print-area max-w-2xl rounded-lg border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b p-5">
        <div>
          <p className="flex items-center gap-2 font-semibold">
            <BrandMark className="h-5 w-7 text-amber-500" />
            WarmMesh
          </p>
          <h2 className="mt-3 text-lg font-semibold">Delivery receipt</h2>
          <p className="mt-0.5">
            {supplies({ quantity: r.receivedQuantity, itemType: r.itemType })} received by {r.shelterName}
          </p>
        </div>
        <Button variant="outline" onClick={() => window.print()} className="print:hidden">
          <Printer />
          Print or save as PDF
        </Button>
      </div>
      <DetailList className="p-5">
        <Detail term="Receipt">
          <Id>{r.receiptId}</Id>
        </Detail>
        <Detail term="Delivery">
          <Id>{r.deliveryId}</Id>
        </Detail>
        {r.parentDeliveryId && (
          <Detail term="Original delivery">
            <Id>{r.parentDeliveryId}</Id>
          </Detail>
        )}
        <Detail term="Status">
          <DeliveryStatusIndicator status={r.status} />
        </Detail>
        <Detail term="Collection centre">
          {r.centreName} <Id>{r.centreId}</Id>
        </Detail>
        <Detail term="Receiving shelter">
          {r.shelterName} <Id>{r.shelterId}</Id>
        </Detail>
        <Detail term="Volunteer">
          {r.volunteerName} <Id>{r.volunteerId}</Id>
        </Detail>
        <Detail term="Item">{ITEM_LABELS[r.itemType]}</Detail>
        <Detail term="Expected">{formatNumber(r.expectedQuantity)}</Detail>
        <Detail term="Received">
          <strong>{formatNumber(r.receivedQuantity)}</strong>
        </Detail>
        <Detail term="Picked up">{formatDateTime(r.pickedUpAt)}</Detail>
        <Detail term="Arrived">{formatDateTime(r.arrivedAt)}</Detail>
        <Detail term="Verified">
          {formatDateTime(r.verifiedAt)} by {r.verifiedByName}
        </Detail>
        <Detail term="Method">QR code</Detail>
      </DetailList>
    </div>
  )
}

export function ReceiptPage({ deliveryId }: { deliveryId: string }) {
  const receipt = useReceipt(deliveryId)
  return receipt.data ? (
    <DeliveryReceipt receipt={receipt.data} />
  ) : (
    <Panel>
      <QueryContent query={receipt}>{() => null}</QueryContent>
    </Panel>
  )
}
