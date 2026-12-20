import { useLocalSearchParams, useRouter } from 'expo-router'
import { Navigation } from 'lucide-react-native'
import { AppText } from '@/components/common/AppText'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { Screen } from '@/components/common/Screen'
import { Section, Surface } from '@/components/common/Surface'
import { supplies } from '@/components/delivery/DeliveryCard'
import { DeliveryStage } from '@/components/delivery/DeliveryStage'
import { LastSync } from '@/components/delivery/LastSync'
import { StopDetails } from '@/components/delivery/StopDetails'
import { Timeline } from '@/components/delivery/Timeline'
import { timeline } from '@/features/deliveries/model'
import { colors } from '@/theme'
import { formatDateTime } from '@/utils/format'
import { navigateTo } from '@/utils/links'

/** Claimed, not collected. Only an administrator at the centre can record the pickup. */
export default function PickupScreen() {
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>()
  const router = useRouter()
  return (
    <DeliveryStage deliveryId={deliveryId} title="Collect supplies" states={['CLAIMED']}>
      {(d, refresh, syncedAt) => (
        <Screen
          onRefresh={refresh}
          footer={<Button label="Navigate to Collection Centre" icon={Navigation} onPress={() => navigateTo(d.centre)} />}
        >
          <AppText variant="display">{`Collect ${supplies(d)}`}</AppText>
          <Banner tone="primary" title="Waiting for pickup confirmation">
            The centre counts the supplies with you and confirms the pickup. This screen then continues by itself.
          </Banner>
          <StopDetails place={d.centre} hoursLabel="Collection hours" instructions={d.pickupInstructions} />
          <Section title="Then deliver to">
            <StopDetails place={d.shelter} hoursLabel="Delivery hours" instructions={d.deliveryInstructions} />
          </Section>
          {d.requiredBy && <AppText variant="strong">{`The shelter needs it by ${formatDateTime(d.requiredBy)}.`}</AppText>}
          <Section title="Progress">
            <Surface>
              <Timeline steps={timeline(d)} />
            </Surface>
          </Section>
          <AppText variant="small" color={colors.muted}>
            {d.deliveryId}
          </AppText>
          <Button
            label="Report a problem"
            variant="secondary"
            onPress={() => router.push({ pathname: '/delivery/disruption/[deliveryId]', params: { deliveryId } })}
          />
          <Button
            label="Cancel this delivery"
            variant="destructive"
            onPress={() => router.push({ pathname: '/delivery/cancel/[deliveryId]', params: { deliveryId } })}
          />
          <LastSync at={syncedAt} />
        </Screen>
      )}
    </DeliveryStage>
  )
}
