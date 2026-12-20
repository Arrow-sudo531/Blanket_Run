import { Eye, EyeOff } from 'lucide-react-native'
import { useState } from 'react'
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form'
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { colors, fonts, radius, space, touch } from '@/theme'

interface TextFieldProps<T extends FieldValues, O extends FieldValues> extends TextInputProps {
  /** `O` is what the form turns its values into, which does not matter here. */
  control: Control<T, unknown, O>
  name: Path<T>
  label: string
  hint?: string
}

export function TextField<T extends FieldValues, O extends FieldValues>({
  control,
  name,
  label,
  hint,
  multiline,
  secureTextEntry,
  style,
  ...props
}: TextFieldProps<T, O>) {
  const [focused, setFocused] = useState(false)
  const [hidden, setHidden] = useState(true)
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState: { error } }) => (
        <View style={styles.field}>
          <AppText variant="smallStrong">{label}</AppText>
          <View>
            <TextInput
              ref={field.ref}
              accessibilityLabel={label}
              accessibilityHint={error?.message ?? hint}
              value={String(field.value ?? '')}
              onChangeText={field.onChange}
              onFocus={() => setFocused(true)}
              onBlur={() => {
                setFocused(false)
                field.onBlur()
              }}
              maxFontSizeMultiplier={1.6}
              placeholderTextColor={colors.muted}
              multiline={multiline}
              secureTextEntry={secureTextEntry && hidden}
              style={[
                styles.input,
                multiline && styles.multiline,
                secureTextEntry && styles.secure,
                focused && styles.focused,
                error && styles.invalid,
                style,
              ]}
              {...props}
            />
            {secureTextEntry && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={hidden ? `Show ${label.toLowerCase()}` : `Hide ${label.toLowerCase()}`}
                onPress={() => setHidden(!hidden)}
                style={styles.reveal}
              >
                {hidden ? <Eye size={22} color={colors.muted} /> : <EyeOff size={22} color={colors.muted} />}
              </Pressable>
            )}
          </View>
          {(error || hint) && (
            <AppText variant="small" color={error ? colors.critical : colors.muted} accessibilityLiveRegion={error ? 'polite' : 'none'}>
              {error?.message ?? hint}
            </AppText>
          )}
        </View>
      )}
    />
  )
}

const styles = StyleSheet.create({
  field: { gap: space.xs + 2 },
  input: {
    minHeight: touch,
    borderWidth: 1,
    borderColor: colors.input,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  multiline: { minHeight: 112, textAlignVertical: 'top', paddingVertical: space.md },
  secure: { paddingRight: touch },
  focused: { borderColor: colors.primary, borderWidth: 2, paddingHorizontal: space.md - 1 },
  invalid: { borderColor: colors.critical },
  reveal: { position: 'absolute', right: 0, top: 0, width: touch, height: touch, alignItems: 'center', justifyContent: 'center' },
})
