import { StyleSheet, Switch, View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { failureMessage } from '@/hooks/useAction'
import { useOnline } from '@/hooks/useOnline'
import { colors, radius, space } from '@/theme'
import type { Volunteer } from '@/types/api'
import { useUpdateVolunteer } from './queries'

/** Shows what the server has, so the switch only moves once the server confirmed the change. */
export function AvailabilityToggle({ volunteer, failed }: { volunteer: Volunteer | undefined; failed: boolean }) {
  const online = useOnline()
  const { run, busy, error } = useUpdateVolunteer()
  const available = volunteer?.availability === 'AVAILABLE'
  const current = (volunteer?.activeDeliveryIds.length ?? 0) > 0
  return (
    <View style={styles.box}>
      <View style={styles.text}>
        <AppText variant="strong" color={colors.onSlate}>
          {!volunteer ? (failed || !online ? 'Availability not known' : 'Checking availability…') : busy ? 'Saving…' : available ? 'Available for deliveries' : 'Not available'}
        </AppText>
        <AppText variant="small" color={colors.onSlateMuted}>
          {error
            ? failureMessage(error)
            : !volunteer
              ? failed || !online
                ? 'It shows here once the server answers.'
                : ''
            : available
              ? 'Coordinators count on you.'
              : current
                ? 'Your current delivery stays yours.'
                : 'You cannot claim deliveries until you switch this on.'}
        </AppText>
      </View>
      <Switch
        accessibilityLabel="Available for deliveries"
        value={available}
        disabled={!volunteer || busy || !online}
        onValueChange={(on) => volunteer && void run({ availability: on ? 'AVAILABLE' : 'UNAVAILABLE', version: volunteer.version })}
        trackColor={{ true: colors.amber, false: colors.muted }}
        thumbColor={colors.surface}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, backgroundColor: colors.slateRaised, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: space.sm },
  text: { flex: 1 },
})
