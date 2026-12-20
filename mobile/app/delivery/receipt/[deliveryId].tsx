import { useLocalSearchParams } from 'expo-router'
import { AppText } from '@/components/common/AppText'
import { Logo } from '@/components/common/Logo'
import { Screen } from '@/components/common/Screen'
import { QueryView } from '@/components/common/States'
import { Fact, Surface } from '@/components/common/Surface'
import { supplies } from '@/components/delivery/DeliveryCard'
import { useReceipt } from '@/features/verification/queries'
import { colors } from '@/theme'
import { formatDateTime, formatNumber } from '@/utils/format'

/** The receipt that the server wrote when the shelter confirmed. */
export default function ReceiptScreen() {
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>()
  const query = useReceipt(deliveryId)
  return (
    <Screen onRefresh={query.refetch}>
      <QueryView query={query}>
        {(r) => (
          <>
            <Logo color={colors.text} />
            <AppText variant="display">{supplies({ quantity: r.receivedQuantity, itemType: r.itemType })}</AppText>
            <AppText>{`Received by ${r.shelterName}`}</AppText>
            <Surface>
              <Fact label="Receipt">{r.receiptId}</Fact>
              <Fact label="Delivery">{r.deliveryId}</Fact>
              {r.parentDeliveryId && <Fact label="Original delivery">{r.parentDeliveryId}</Fact>}
              <Fact label="Collected from">{r.centreName}</Fact>
              <Fact label="Volunteer">{r.volunteerName}</Fact>
              <Fact label="Expected and received">{`${formatNumber(r.expectedQuantity)} and ${formatNumber(r.receivedQuantity)}`}</Fact>
            </Surface>
            <Surface>
              <Fact label="Picked up">{formatDateTime(r.pickedUpAt)}</Fact>
              <Fact label="Arrived">{formatDateTime(r.arrivedAt)}</Fact>
              <Fact label="Verified">{`${formatDateTime(r.verifiedAt)} by ${r.verifiedByName}`}</Fact>
              <Fact label="Method">QR code</Fact>
            </Surface>
          </>
        )}
      </QueryView>
    </Screen>
  )
}
