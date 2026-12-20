import { useLocalSearchParams, useRouter } from 'expo-router'
import { CircleCheck, ReceiptText } from 'lucide-react-native'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { Badge } from '@/components/common/Badge'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Screen } from '@/components/common/Screen'
import { Fact, Section, Surface } from '@/components/common/Surface'
import { supplies } from '@/components/delivery/DeliveryCard'
import { DeliveryStage } from '@/components/delivery/DeliveryStage'
import { LastSync } from '@/components/delivery/LastSync'
import { RouteRail } from '@/components/delivery/RouteRail'
import { PRIORITY_LABELS, PRIORITY_TONES, STATUS_LABELS, STATUS_TONES } from '@/features/deliveries/labels'
import { claimObstacles, pickupKm } from '@/features/deliveries/model'
import { useClaim } from '@/features/deliveries/queries'
import { useVolunteer } from '@/features/volunteers/queries'
import { failureMessage, failureTitle } from '@/hooks/useAction'
import { useOnline } from '@/hooks/useOnline'
import { usePosition } from '@/hooks/usePosition'
import { colors, radius, space } from '@/theme'
import type { Delivery } from '@/types/api'
import { formatDateTime, formatHours, formatKm, formatNumber } from '@/utils/format'

/** An order that can be claimed, or a delivery that is over. Every other state has its own screen. */
export default function DeliveryScreen() {
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>()
  return (
    <DeliveryStage deliveryId={deliveryId} title="Delivery" states={['PENDING', 'DELIVERED', 'CANCELLED', 'SUPERSEDED']}>
      {(delivery, refresh, syncedAt) =>
        delivery.status === 'PENDING' ? (
          <Order delivery={delivery} refresh={refresh} syncedAt={syncedAt} />
        ) : delivery.status === 'DELIVERED' ? (
          <Verified delivery={delivery} refresh={refresh} />
        ) : (
          <Screen onRefresh={refresh}>
            <Closed delivery={delivery} />
            <LastSync at={syncedAt} />
          </Screen>
        )
      }
    </DeliveryStage>
  )
}

interface OrderProps {
  delivery: Delivery
  refresh: () => Promise<unknown>
  syncedAt: number
}

function Order({ delivery: d, refresh, syncedAt }: OrderProps) {
  const router = useRouter()
  const online = useOnline()
  const volunteer = useVolunteer()
  const { position } = usePosition()
  const claim = useClaim(d.deliveryId)
  const [asking, setAsking] = useState(false)
  const obstacles = volunteer.data ? claimObstacles(d, volunteer.data) : []
  const distance = pickupKm(d, position)

  function confirm() {
    setAsking(false)
    void claim.run({ version: d.version })
  }

  const footer = claim.gone ? (
    <Button label="See other deliveries" onPress={() => router.dismissTo('/deliveries')} />
  ) : (
    <Button
      label={claim.error?.uncertain ? 'Try to claim again' : 'Claim delivery'}
      busy={claim.busy}
      disabled={!online || !volunteer.data || obstacles.length > 0}
      onPress={() => setAsking(true)}
    />
  )
  return (
    <Screen onRefresh={refresh} footer={footer}>
      {claim.error && (
        <Banner tone="critical" title={claim.gone ? 'Already taken' : failureTitle(claim.error, 'Not claimed')}>
          {claim.gone ? 'Another volunteer was faster, or the order was withdrawn. The list is up to date again.' : failureMessage(claim.error)}
        </Banner>
      )}
      <View style={styles.head}>
        <Badge label={`${PRIORITY_LABELS[d.priority]} priority`} tone={PRIORITY_TONES[d.priority]} />
        <AppText variant="display">{supplies(d)}</AppText>
        <AppText variant="small" color={colors.muted}>
          {d.deliveryId}
        </AppText>
      </View>
      {volunteer.data && !claim.error && (
        <Banner tone={obstacles.length ? 'primary' : 'good'} title={obstacles.length ? 'You cannot claim this now' : 'This fits you'}>
          {obstacles.length ? obstacles.join('\n') : `You can carry ${formatNumber(volunteer.data.carryingCapacity)} items, and this needs room for ${formatNumber(d.requiredCapacity)}.`}
        </Banner>
      )}
      <Surface>
        <RouteRail from={d.centre} to={d.shelter}>
          {`${distance === null ? '' : `${formatKm(distance)} from you to the centre. `}${formatKm(d.straightLineKm)} from there to the shelter. The way by road is longer.`}
        </RouteRail>
      </Surface>
      <Surface>
        <View style={styles.facts}>
          <Fact label="Needed by">{d.requiredBy ? formatDateTime(d.requiredBy) : 'No deadline'}</Fact>
          <Fact label="Room needed">{`${formatNumber(d.requiredCapacity)} items`}</Fact>
          <Fact label="Collection hours">{d.centre.hours ? formatHours(d.centre.hours) : 'Not given'}</Fact>
          <Fact label="Delivery hours">{d.shelter.hours ? formatHours(d.shelter.hours) : 'Not given'}</Fact>
          <Fact label="Posted">{formatDateTime(d.createdAt)}</Fact>
        </View>
      </Surface>
      <Section title="Instructions">
        <Surface>
          <Fact label="Pickup">{d.pickupInstructions ?? 'None'}</Fact>
          <Fact label="Delivery">{d.deliveryInstructions ?? 'None'}</Fact>
        </Surface>
      </Section>
      <AppText variant="small" color={colors.muted}>
        You see who to call once the delivery is yours.
      </AppText>
      <LastSync at={syncedAt} />
      <ConfirmDialog open={asking} title="Claim this delivery?" confirm="Yes, claim it" onConfirm={confirm} onClose={() => setAsking(false)}>
        {`You take ${supplies(d)} from ${d.centre.name} to ${d.shelter.name}. The shelter counts on it, so only claim it if you can go.`}
      </ConfirmDialog>
    </Screen>
  )
}

/** The shelter's confirmation, as the server recorded it. */
function Verified({ delivery: d, refresh }: { delivery: Delivery; refresh: () => Promise<unknown> }) {
  const router = useRouter()
  return (
    <Screen
      onRefresh={refresh}
      footer={
        <>
          <Button
            label="View Receipt"
            icon={ReceiptText}
            onPress={() => router.push({ pathname: '/delivery/receipt/[deliveryId]', params: { deliveryId: d.deliveryId } })}
          />
          <Button label="Return to Home" variant="secondary" onPress={() => router.dismissTo('/')} />
        </>
      }
    >
      <View style={styles.success}>
        <CircleCheck size={48} color={colors.good} />
        <AppText variant="title" color={colors.good} style={styles.centred}>
          Delivery Verified Successfully
        </AppText>
        <AppText color={colors.good} style={styles.centred}>{`${d.shelter.name} received and counted your supplies. Thank you.`}</AppText>
      </View>
      <Surface>
        <Fact label="Delivery reference">{d.deliveryId}</Fact>
        <Fact label="Shelter">{d.shelter.name}</Fact>
        <Fact label="Verified supplies">{supplies({ quantity: d.receivedQuantity ?? d.quantity, itemType: d.itemType })}</Fact>
        {d.completedAt && <Fact label="Completed">{formatDateTime(d.completedAt)}</Fact>}
        <Fact label="Verified by">{d.verifiedByName ?? 'The shelter'}</Fact>
        <Fact label="Method">QR code</Fact>
      </Surface>
    </Screen>
  )
}

function Closed({ delivery: d }: { delivery: Delivery }) {
  return (
    <>
      <View style={styles.head}>
        <Badge label={STATUS_LABELS[d.status]} tone={STATUS_TONES[d.status]} />
        <AppText variant="display">{supplies(d)}</AppText>
        <AppText variant="small" color={colors.muted}>
          {d.deliveryId}
        </AppText>
      </View>
      <Surface>
        <RouteRail from={d.centre} to={d.shelter} />
      </Surface>
      <Surface>
        <View style={styles.facts}>
          {d.claimedAt && <Fact label="Claimed">{formatDateTime(d.claimedAt)}</Fact>}
          {d.pickedUpAt && <Fact label="Collected">{formatDateTime(d.pickedUpAt)}</Fact>}
          {d.closedAt && <Fact label="Closed">{formatDateTime(d.closedAt)}</Fact>}
        </View>
        {d.closeReason && <Fact label="Reason">{d.closeReason}</Fact>}
      </Surface>
    </>
  )
}

const styles = StyleSheet.create({
  head: { gap: space.xs },
  success: { alignItems: 'center', gap: space.sm, padding: space.xl, borderRadius: radius.lg, backgroundColor: colors.goodSoft },
  centred: { textAlign: 'center' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
})
