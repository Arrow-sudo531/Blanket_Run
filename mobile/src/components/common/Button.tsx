import type { LucideIcon } from 'lucide-react-native'
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native'
import { colors, radius, space, touch } from '@/theme'
import { AppText } from './AppText'

const VARIANTS = {
  primary: { background: colors.primary, pressed: colors.primaryPressed, border: colors.primary, text: colors.onPrimary },
  secondary: { background: colors.surface, pressed: colors.subtle, border: colors.input, text: colors.text },
  destructive: { background: colors.surface, pressed: colors.criticalSoft, border: colors.critical, text: colors.critical },
  plain: { background: 'transparent', pressed: colors.subtle, border: 'transparent', text: colors.primary },
} as const

interface ButtonProps {
  label: string
  /** Read out instead of the label, where that needs more context. */
  spoken?: string
  onPress: () => void
  variant?: keyof typeof VARIANTS
  icon?: LucideIcon
  busy?: boolean
  disabled?: boolean
  style?: ViewStyle
}

export function Button({ label, spoken, onPress, variant = 'primary', icon: Icon, busy = false, disabled = false, style }: ButtonProps) {
  const look = VARIANTS[variant]
  const off = disabled || busy
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken ?? label}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: pressed ? look.pressed : look.background, borderColor: look.border },
        disabled && !busy && styles.disabled,
        style,
      ]}
    >
      <View style={styles.content}>
        {busy ? <ActivityIndicator color={look.text} /> : Icon && <Icon size={20} color={look.text} />}
        <AppText variant="strong" color={look.text} style={styles.label}>
          {label}
        </AppText>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: { minHeight: touch, justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.lg, paddingVertical: space.sm },
  disabled: { opacity: 0.45 },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  label: { textAlign: 'center', flexShrink: 1 },
})
