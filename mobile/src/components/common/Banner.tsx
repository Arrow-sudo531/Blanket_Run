import { CircleCheck, Info, TriangleAlert } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { radius, space, tones, type Tone } from '@/theme'
import { AppText } from './AppText'

interface BannerProps {
  tone: Tone
  title?: string
  children: ReactNode
}

/** A message about the screen it is on. Problems are read out when they appear. */
export function Banner({ tone, title, children }: BannerProps) {
  const Icon = tone === 'critical' ? TriangleAlert : tone === 'good' ? CircleCheck : Info
  const { text, soft } = tones[tone]
  return (
    <View
      style={[styles.banner, { backgroundColor: soft }]}
      accessibilityRole={tone === 'critical' ? 'alert' : undefined}
      accessibilityLiveRegion={tone === 'critical' ? 'assertive' : 'polite'}
    >
      <Icon size={20} color={text} style={styles.icon} />
      <View style={styles.body}>
        {title && (
          <AppText variant="strong" color={text}>
            {title}
          </AppText>
        )}
        {typeof children === 'string' ? <AppText variant="small" color={text}>{children}</AppText> : children}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', gap: space.md, borderRadius: radius.md, padding: space.md },
  icon: { marginTop: 2 },
  body: { flex: 1, gap: space.xs },
})
