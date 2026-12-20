import { ChevronRight, type LucideIcon } from 'lucide-react-native'
import { Pressable, StyleSheet, View } from 'react-native'
import { colors, space } from '@/theme'
import { AppText } from './AppText'

interface ListRowProps {
  title: string
  detail?: string
  icon?: LucideIcon
  iconColor?: string
  onPress: () => void
}

export function ListRow({ title, detail, icon: Icon, iconColor = colors.muted, onPress }: ListRowProps) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {Icon && <Icon size={22} color={iconColor} />}
      <View style={styles.text}>
        <AppText variant="strong">{title}</AppText>
        {detail && (
          <AppText variant="small" color={colors.muted}>
            {detail}
          </AppText>
        )}
      </View>
      <ChevronRight size={20} color={colors.muted} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: space.sm },
  pressed: { opacity: 0.6 },
  text: { flex: 1 },
})
