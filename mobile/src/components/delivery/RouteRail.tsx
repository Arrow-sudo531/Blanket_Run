import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { colors, space } from '@/theme'

interface Stop {
  name: string
  address: string
}

/** From the collection centre to the shelter. */
export function RouteRail({ from, to, children }: { from: Stop; to: Stop; children?: string }) {
  return (
    <View>
      <RouteStop label="Collect from" stop={from} dot={styles.start} line />
      <RouteStop label="Deliver to" stop={to} dot={styles.end} />
      {children && (
        <AppText variant="small" color={colors.muted} style={styles.note}>
          {children}
        </AppText>
      )}
    </View>
  )
}

function RouteStop({ label, stop, dot, line }: { label: string; stop: Stop; dot: object; line?: boolean }) {
  return (
    <View style={styles.stop}>
      <View style={styles.rail}>
        <View style={[styles.dot, dot]} />
        {line && <View style={styles.line} />}
      </View>
      <View style={[styles.text, line && styles.spaced]}>
        <AppText variant="small" color={colors.muted}>
          {label}
        </AppText>
        <AppText variant="strong">{stop.name}</AppText>
        <AppText variant="small" color={colors.muted}>
          {stop.address}
        </AppText>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  stop: { flexDirection: 'row', gap: space.md },
  rail: { width: 16, alignItems: 'center' },
  dot: { width: 14, height: 14, marginTop: 4 },
  start: { borderRadius: 7, borderWidth: 3, borderColor: colors.primary, backgroundColor: colors.surface },
  end: { borderRadius: 3, backgroundColor: colors.slate },
  line: { flex: 1, width: 2, marginTop: 4, backgroundColor: colors.input },
  text: { flex: 1 },
  spaced: { paddingBottom: space.lg },
  note: { marginTop: space.sm, marginLeft: 16 + space.md },
})
