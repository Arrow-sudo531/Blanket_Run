import { Text, type TextProps } from 'react-native'
import { colors, type } from '@/theme'

export interface AppTextProps extends TextProps {
  variant?: keyof typeof type
  color?: string
}

/** Follows the phone's text size, up to a limit at which the layouts still work. */
export function AppText({ variant = 'body', color = colors.text, style, ...props }: AppTextProps) {
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      accessibilityRole={variant === 'title' || variant === 'heading' || variant === 'display' ? 'header' : undefined}
      {...props}
      style={[type[variant], { color }, style]}
    />
  )
}
