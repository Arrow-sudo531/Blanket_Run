import { WifiOff } from 'lucide-react-native'
import { StyleSheet, View } from 'react-native'
import { useOnline } from '@/hooks/useOnline'
import { colors, space } from '@/theme'
import { AppText } from './AppText'

export function OfflineBar() {
  if (useOnline()) return null
  return (
    <View style={styles.bar} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <WifiOff size={18} color={colors.onSlate} />
      <AppText variant="small" color={colors.onSlate} style={styles.text}>
        No connection. You see what was loaded last, and cannot change anything.
      </AppText>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.slateRaised, paddingHorizontal: space.lg, paddingVertical: space.sm },
  text: { flex: 1 },
})
