import { Pressable, StyleSheet, View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { colors, radius, space } from '@/theme'

interface ChoicesProps<T> {
  label: string
  options: { value: T; label: string }[]
  value: T | undefined
  onChange: (value: T) => void
  error?: string
  hideLabel?: boolean
}

/** One of a few options, all visible at once. */
export function Choices<T extends string | number | null>({ label, options, value, onChange, error, hideLabel }: ChoicesProps<T>) {
  return (
    <View style={styles.field} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {!hideLabel && <AppText variant="smallStrong">{label}</AppText>}
      <View style={styles.options}>
        {options.map((option) => {
          const selected = option.value === value
          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={option.label}
              onPress={() => onChange(option.value)}
              style={({ pressed }) => [styles.option, selected && styles.selected, pressed && !selected && styles.pressed]}
            >
              <AppText variant="smallStrong" color={selected ? colors.onSlate : colors.text}>
                {option.label}
              </AppText>
            </Pressable>
          )
        })}
      </View>
      {error && (
        <AppText variant="small" color={colors.critical} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  option: { minHeight: 48, justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: radius.full, borderWidth: 1, borderColor: colors.input, backgroundColor: colors.surface },
  selected: { backgroundColor: colors.slate, borderColor: colors.slate },
  pressed: { backgroundColor: colors.subtle },
})
