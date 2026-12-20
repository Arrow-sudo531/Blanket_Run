import { useLocalSearchParams, useRouter } from 'expo-router'
import { Hourglass, QrCode } from 'lucide-react-native'
import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { Button } from '@/components/common/Button'
import { Screen } from '@/components/common/Screen'
import { Fact, Section, Surface } from '@/components/common/Surface'
import { supplies } from '@/components/delivery/DeliveryCard'
import { DeliveryStage } from '@/components/delivery/DeliveryStage'
import { LastSync } from '@/components/delivery/LastSync'
import { StopDetails } from '@/components/delivery/StopDetails'
import { Timeline } from '@/components/delivery/Timeline'
import { STATUS_LABELS } from '@/features/deliveries/labels'
import { timeline } from '@/features/deliveries/model'
import { colors, radius, space } from '@/theme'
import { formatDateTime } from '@/utils/format'

/** Arrived. The volunteer cannot complete it: the shelter does, by scanning the volunteer's code and counting the supplies. */
export default function VerificationScreen() {
  const router = useRouter()
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>()
  return (
    <DeliveryStage deliveryId={deliveryId} title="Arrived" states={['AWAITING_VERIFICATION']}>
      {(d, refresh, syncedAt) => (
        <Screen
          onRefresh={refresh}
          footer={
            <Button
              label="Show Delivery QR"
              icon={QrCode}
              onPress={() => router.push({ pathname: '/delivery/qr/[deliveryId]', params: { deliveryId: d.deliveryId } })}
            />
          }
        >
          <View style={styles.hero}>
            <Hourglass size={28} color={colors.amber} />
            <AppText variant="title" color={colors.onSlate}>
              Awaiting shelter verification
            </AppText>
            <AppText color={colors.onSlateMuted}>
              {`Hand ${supplies(d)} over at ${d.shelter.name}. It counts as completed once the shelter has verified it.`}
            </AppText>
          </View>
          <Surface>
            <Fact label="Delivery reference">{d.deliveryId}</Fact>
            <View style={styles.facts}>
              <Fact label="Supplies">{supplies(d)}</Fact>
              <Fact label="Status">{STATUS_LABELS[d.status]}</Fact>
              {d.volunteer && <Fact label="Volunteer">{d.volunteer.name}</Fact>}
              {d.arrivedAt && <Fact label="Arrived">{formatDateTime(d.arrivedAt)}</Fact>}
            </View>
          </Surface>
          <Surface>
            <Fact label="Collected from">{d.centre.name}</Fact>
            <Fact label="What to do">Hand the supplies to the shelter manager. Then show your QR code, so that they can confirm what they counted.</Fact>
          </Surface>
          <StopDetails place={d.shelter} hoursLabel="Delivery hours" instructions={d.deliveryInstructions} />
          <Section title="Progress">
            <Surface>
              <Timeline steps={timeline(d)} />
            </Surface>
          </Section>
          <LastSync at={syncedAt} />
        </Screen>
      )}
    </DeliveryStage>
  )
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.slate, borderRadius: radius.lg, padding: space.xl, gap: space.sm },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
})
