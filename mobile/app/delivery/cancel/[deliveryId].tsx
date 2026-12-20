import { useLocalSearchParams } from 'expo-router'
import { AppText } from '@/components/common/AppText'
import { Screen } from '@/components/common/Screen'
import { supplies } from '@/components/delivery/DeliveryCard'
import { DeliveryStage } from '@/components/delivery/DeliveryStage'
import { ReasonForm } from '@/components/forms/ReasonForm'
import { useCancellation } from '@/features/deliveries/queries'

/** Only before pickup. Once the supplies are on the way, a problem is reported instead. */
export default function CancelScreen() {
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>()
  const cancellation = useCancellation(deliveryId)
  return (
    <DeliveryStage deliveryId={deliveryId} title="Cancel delivery" states={['CLAIMED']} form>
      {(d) => (
        <Screen>
          <AppText variant="title">{`Give up ${supplies(d)} for ${d.shelter.name}?`}</AppText>
          <AppText>The supplies go back to the stock of the centre, and the shelter still needs them. This cannot be undone.</AppText>
          <ReasonForm
            label="Why can you not do it?"
            submit="Cancel this delivery"
            busy={cancellation.busy}
            error={cancellation.error}
            onSubmit={(reason) => void cancellation.run({ reason, version: d.version })}
          />
        </Screen>
      )}
    </DeliveryStage>
  )
}
