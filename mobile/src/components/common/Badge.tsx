import { StyleSheet, View } from 'react-native'
import { radius, space, tones, type Tone } from '@/theme'
import { AppText } from './AppText'

export function Badge({ label, tone }: { label: string; tone: Tone }) {
  return (
    <View style={[styles.badge, { backgroundColor: tones[tone].soft }]}>
      <AppText variant="smallStrong" color={tones[tone].text}>
        {label}
      </AppText>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', borderRadius: radius.sm, paddingHorizontal: space.sm, paddingVertical: 2 },
})
