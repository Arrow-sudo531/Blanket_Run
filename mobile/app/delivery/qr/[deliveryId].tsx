import { useLocalSearchParams } from 'expo-router'
import { RefreshCw } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import { AppText } from '@/components/common/AppText'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { Logo } from '@/components/common/Logo'
import { Screen } from '@/components/common/Screen'
import { Fact, Surface } from '@/components/common/Surface'
import { supplies } from '@/components/delivery/DeliveryCard'
import { DeliveryStage } from '@/components/delivery/DeliveryStage'
import { LastSync } from '@/components/delivery/LastSync'
import { STATUS_LABELS } from '@/features/deliveries/labels'
import { useSecondsLeft, useVerificationPass } from '@/features/verification/queries'
import { useOnline } from '@/hooks/useOnline'
import { colors, radius, space } from '@/theme'
import type { Delivery } from '@/types/api'
import { formatCountdown } from '@/utils/format'

/** The volunteer waits here for the shelter, so it asks more often than other screens. */
const POLL = 5_000
const QUIET_ZONE = 16

export default function QrScreen() {
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>()
  return (
    // Once the shelter has confirmed, this closes and the screen below shows the result.
    <DeliveryStage deliveryId={deliveryId} title="Delivery QR" states={['AWAITING_VERIFICATION']} poll={POLL} form>
      {(delivery, refresh, syncedAt) => <DeliveryPass delivery={delivery} refresh={refresh} syncedAt={syncedAt} />}
    </DeliveryStage>
  )
}

function DeliveryPass({ delivery: d, refresh, syncedAt }: { delivery: Delivery; refresh: () => Promise<unknown>; syncedAt: number }) {
  const online = useOnline()
  const { pass, renew, busy, error } = useVerificationPass(d.deliveryId, () => void refresh())
  const seconds = useSecondsLeft(pass)
  const [asText, setAsText] = useState(false)
  const [checking, setChecking] = useState(false)
  const { width } = useWindowDimensions()
  const size = Math.min(width - 4 * space.lg, 320) - 2 * QUIET_ZONE
  const expired = pass !== null && seconds === 0

  // One code when the screen opens. After that only the volunteer asks for another.
  useEffect(() => void renew(), [renew])

  async function check() {
    setChecking(true)
    await refresh()
    setChecking(false)
  }

  return (
    <Screen
      onRefresh={refresh}
      footer={
        <>
          <Button label="Refresh Status" icon={RefreshCw} busy={checking} disabled={!online} onPress={() => void check()} />
          <Button
            label="Generate New Code"
            variant={pass && !expired ? 'plain' : 'secondary'}
            busy={busy}
            disabled={!online}
            onPress={() => void renew()}
          />
        </>
      }
    >
      <View style={styles.pass}>
        <Logo />
        {pass && !expired ? (
          <>
            <View style={styles.code} accessible accessibilityRole="image" accessibilityLabel="Delivery QR code">
              <QRCode value={pass.code} size={size} quietZone={QUIET_ZONE} ecl="M" color="#000000" backgroundColor="#ffffff" />
            </View>
            <AppText variant="heading" color={colors.onSlate}>{`Valid for ${formatCountdown(seconds)}`}</AppText>
          </>
        ) : (
          <AppText color={colors.onSlateMuted} style={styles.centred}>
            {busy ? 'Getting a code from the server' : expired ? 'This code has expired. Generate a new one.' : 'There is no valid code on this screen.'}
          </AppText>
        )}
      </View>
      {error && (
        <Banner tone="critical" title="No code">
          {error.uncertain ? 'The server did not answer. Check your connection, then generate a new code.' : error.message}
        </Banner>
      )}
      <AppText style={styles.centred}>Show this code to the authorized shelter manager to confirm receipt of the supplies.</AppText>
      <Surface>
        <Fact label="Delivery reference">{d.deliveryId}</Fact>
        <Fact label="Shelter">{d.shelter.name}</Fact>
        <Fact label="Expected supplies">{supplies(d)}</Fact>
        <Fact label="Status">{STATUS_LABELS[d.status]}</Fact>
      </Surface>
      {pass && !expired && (
        <>
          <Button label={asText ? 'Hide the text' : 'Show the code as text'} variant="plain" onPress={() => setAsText(!asText)} />
          {asText && (
            <Surface>
              <Fact label="For a shelter without a camera">{pass.code}</Fact>
            </Surface>
          )}
        </>
      )}
      <LastSync at={syncedAt} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  pass: { alignItems: 'center', gap: space.lg, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.slate },
  code: { borderRadius: radius.sm, overflow: 'hidden', backgroundColor: '#ffffff' },
  centred: { textAlign: 'center' },
})
