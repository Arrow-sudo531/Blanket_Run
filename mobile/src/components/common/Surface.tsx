import type { ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { colors, radius, space } from '@/theme'
import { AppText } from './AppText'

/** A white panel. Panels are never put inside each other; lines separate what is in one. */
export function Surface({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.surface, style]}>{children}</View>
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <AppText variant="heading" style={styles.title}>
          {title}
        </AppText>
        {action}
      </View>
      {children}
    </View>
  )
}

export const Divider = () => <View style={styles.divider} />

/** A label with its value below it. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.fact}>
      <AppText variant="small" color={colors.muted}>
        {label}
      </AppText>
      {typeof children === 'string' ? <AppText variant="strong">{children}</AppText> : children}
    </View>
  )
}

const styles = StyleSheet.create({
  surface: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  section: { gap: space.sm },
  heading: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 32 },
  title: { flex: 1 },
  divider: { height: 1, backgroundColor: colors.border },
  fact: { gap: 2, minWidth: 120, flexGrow: 1, flexShrink: 1 },
})
