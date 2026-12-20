import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { Badge } from '@/components/common/Badge'
import { Button } from '@/components/common/Button'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Screen } from '@/components/common/Screen'
import { QueryView } from '@/components/common/States'
import { Divider, Fact, Section, Surface } from '@/components/common/Surface'
import { useAuth } from '@/features/auth/AuthProvider'
import { VEHICLE_LABELS } from '@/features/deliveries/labels'
import { NotificationSetting } from '@/features/notifications/NotificationSetting'
import { useVolunteer } from '@/features/volunteers/queries'
import { usePosition, type PositionState } from '@/hooks/usePosition'
import { colors, space } from '@/theme'
import { formatNumber } from '@/utils/format'

const LOCATION: Record<PositionState['status'], string> = {
  on: 'Allowed while the app is open. It stays on your phone unless you add it to a problem report.',
  off: 'Off. You can still use everything except distances from you.',
  blocked: 'Blocked in the settings of your phone.',
  failed: 'Allowed, but your phone does not know where it is. Check that location is switched on.',
}

export default function ProfileScreen() {
  const { signOut } = useAuth()
  const router = useRouter()
  const volunteer = useVolunteer()
  const location = usePosition()
  const [leaving, setLeaving] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <Screen inTabs onRefresh={volunteer.refetch}>
      <QueryView query={volunteer}>
        {(v) => (
          <Surface>
            <View style={styles.name}>
              <View style={styles.fill}>
                <AppText variant="title">{v.name}</AppText>
                <AppText color={colors.muted}>{v.email}</AppText>
              </View>
              <Badge label="Approved" tone="good" />
            </View>
            <Divider />
            <Fact label="Phone number">{v.contactNumber}</Fact>
            <Fact label="Service area">{v.serviceArea ?? 'Not given'}</Fact>
            <Button label="Change contact details" variant="secondary" onPress={() => router.push('/edit-profile')} />
            <Divider />
            <View style={styles.facts}>
              <Fact label="Vehicle">{VEHICLE_LABELS[v.vehicleType]}</Fact>
              <Fact label="Can carry">{`${formatNumber(v.carryingCapacity)} items`}</Fact>
            </View>
            <AppText variant="small" color={colors.muted}>
              Ask a coordinator if your vehicle or what you can carry has changed.
            </AppText>
          </Surface>
        )}
      </QueryView>
      <Section title="Settings">
        <Surface>
          <NotificationSetting />
          <Divider />
          <View>
            <AppText variant="strong">Location</AppText>
            <AppText variant="small" color={colors.muted}>
              {LOCATION[location.status]}
            </AppText>
          </View>
          {location.status === 'off' && <Button label="Allow location" variant="secondary" busy={location.asking} onPress={() => void location.request()} />}
          {location.status === 'blocked' && <Button label="Open phone settings" variant="secondary" onPress={() => void Linking.openSettings()} />}
        </Surface>
      </Section>
      <Button label="Sign out" variant="destructive" busy={busy} onPress={() => setLeaving(true)} />
      <AppText variant="small" color={colors.muted} style={styles.version}>
        {`WarmMesh Volunteer ${Constants.expoConfig?.version ?? ''}`}
      </AppText>
      <ConfirmDialog
        open={leaving}
        title="Sign out?"
        confirm="Sign out"
        cancel="Stay signed in"
        destructive
        onClose={() => setLeaving(false)}
        onConfirm={() => {
          setLeaving(false)
          setBusy(true)
          void signOut()
        }}
      >
        Stored deliveries are removed from this phone, and it gets no more notifications. Your deliveries stay yours.
      </ConfirmDialog>
    </Screen>
  )
}

const styles = StyleSheet.create({
  name: { flexDirection: 'row', gap: space.md },
  fill: { flex: 1 },
  facts: { flexDirection: 'row', gap: space.lg },
  version: { textAlign: 'center' },
})
