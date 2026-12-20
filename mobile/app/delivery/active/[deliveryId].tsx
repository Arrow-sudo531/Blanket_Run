import { useLocalSearchParams, useRouter } from 'expo-router'
import { MapPinCheck, Navigation, TriangleAlert } from 'lucide-react-native'
import { useState } from 'react'
import { AppText } from '@/components/common/AppText'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Screen } from '@/components/common/Screen'
import { Section, Surface } from '@/components/common/Surface'
import { supplies } from '@/components/delivery/DeliveryCard'
import { DeliveryStage } from '@/components/delivery/DeliveryStage'
import { LastSync } from '@/components/delivery/LastSync'
import { StopDetails } from '@/components/delivery/StopDetails'
import { Timeline } from '@/components/delivery/Timeline'
import { DISRUPTION_LABELS } from '@/features/deliveries/labels'
import { timeline } from '@/features/deliveries/model'
import { useArrival } from '@/features/deliveries/queries'
import { failureMessage, failureTitle } from '@/hooks/useAction'
import { useOnline } from '@/hooks/useOnline'
import { colors } from '@/theme'
import type { Delivery } from '@/types/api'
import { formatDateTime } from '@/utils/format'
import { navigateTo } from '@/utils/links'

export default function ActiveDeliveryScreen() {
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>()
  return (
    <DeliveryStage deliveryId={deliveryId} title="Your delivery" states={['IN_TRANSIT', 'REQUIRES_REVIEW']}>
      {(delivery, refresh, syncedAt) => <Active delivery={delivery} refresh={refresh} syncedAt={syncedAt} />}
    </DeliveryStage>
  )
}

function Active({ delivery: d, refresh, syncedAt }: { delivery: Delivery; refresh: () => Promise<unknown>; syncedAt: number }) {
  const router = useRouter()
  const online = useOnline()
  const arrival = useArrival(d.deliveryId)
  const [asking, setAsking] = useState(false)
  const moving = d.status === 'IN_TRANSIT'

  function arrive() {
    setAsking(false)
    void arrival.run({ version: d.version })
  }

  return (
    // Starts at the top again after a change, where the instruction that belongs to it is.
    <Screen
      key={`${d.status} ${d.openPlanId}`}
      onRefresh={refresh}
      footer={
        moving ? (
          <>
            <Button label="Navigate to Shelter" icon={Navigation} onPress={() => navigateTo(d.shelter)} />
            <Button label="I have arrived" icon={MapPinCheck} variant="secondary" busy={arrival.busy} disabled={!online} onPress={() => setAsking(true)} />
          </>
        ) : d.openPlanId ? (
          <Button
            label="Review the new destination"
            onPress={() => router.push({ pathname: '/reallocation/[planId]', params: { planId: d.openPlanId! } })}
          />
        ) : undefined
      }
    >
      <AppText variant="display">{supplies(d)}</AppText>
      {arrival.error && (
        <Banner tone="critical" title={failureTitle(arrival.error, 'Arrival not recorded')}>
          {failureMessage(arrival.error)}
        </Banner>
      )}
      {d.openPlanId ? (
        <Banner tone="critical" title="Your delivery assignment has changed.">
          Do not go on to the shelter below until you have read the new plan.
        </Banner>
      ) : (
        d.status === 'REQUIRES_REVIEW' && <UnderReview delivery={d} />
      )}
      <StopDetails place={d.shelter} hoursLabel="Delivery hours" instructions={d.deliveryInstructions} />
      {d.requiredBy && <AppText variant="strong">{`The shelter needs it by ${formatDateTime(d.requiredBy)}.`}</AppText>}
      <Section title="Progress">
        <Surface>
          <Timeline steps={timeline(d)} />
        </Surface>
      </Section>
      <Section title={d.pickedUpAt ? 'Collected from' : 'Collect from'}>
        <StopDetails place={d.centre} hoursLabel="Collection hours" instructions={d.pickupInstructions} navigate={moving ? undefined : 'Navigate to Collection Centre'} />
      </Section>
      {moving && (
        <Button
          label="Report a problem"
          icon={TriangleAlert}
          variant="secondary"
          onPress={() => router.push({ pathname: '/delivery/disruption/[deliveryId]', params: { deliveryId: d.deliveryId } })}
        />
      )}
      <AppText variant="small" color={colors.muted}>
        {d.deliveryId}
      </AppText>
      <LastSync at={syncedAt} />
      <ConfirmDialog open={asking} title="Are you at the shelter?" confirm="Yes, I have arrived" onConfirm={arrive} onClose={() => setAsking(false)}>
        {`This tells the coordinators that ${supplies(d)} are at ${d.shelter.name}. The shelter still has to verify them.`}
      </ConfirmDialog>
    </Screen>
  )
}

function UnderReview({ delivery: { issue, pickedUpAt } }: { delivery: Delivery }) {
  // The report itself, with its ID, is only for administrators and the shelter.
  if (issue?.kind === 'RECEIPT_DISCREPANCY') {
    return (
      <Banner tone="primary" title="The shelter counted a different quantity">
        {`${issue.details}\nA coordinator is deciding what happens next. Leave the supplies where they are until then. If the shelter should verify them again, you can show a new code.`}
      </Banner>
    )
  }
  return (
    <Banner tone="primary" title={issue?.disruption ? DISRUPTION_LABELS[issue.disruption.type] : 'Paused for review'}>
      {`${issue ? `${issue.details}\n` : ''}A coordinator is deciding what happens next. ${
        pickedUpAt ? 'Keep the supplies with you, and wait for their decision.' : 'Wait for their decision before you collect anything.'
      }`}
    </Banner>
  )
}
