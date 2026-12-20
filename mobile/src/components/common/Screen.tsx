import { useState, type ReactNode } from 'react'
import { KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useOnline } from '@/hooks/useOnline'
import { colors, space } from '@/theme'
import { OfflineBar } from './OfflineBar'

interface ScreenProps {
  children: ReactNode
  /** Stays in reach of the thumb, above the system's navigation bar. */
  footer?: ReactNode
  onRefresh?: () => Promise<unknown>
  /** For screens without a header: covers the status bar. */
  top?: ReactNode
  /** Tab screens sit above the tab bar, which keeps clear of the navigation bar itself. */
  inTabs?: boolean
  style?: StyleProp<ViewStyle>
}

export function Screen({ children, footer, onRefresh, top, inTabs = false, style }: ScreenProps) {
  const insets = useSafeAreaInsets()
  const online = useOnline()
  const bottom = inTabs ? 0 : insets.bottom
  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      {top}
      <OfflineBar />
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.content, { paddingBottom: space.xl + (footer ? 0 : bottom) }, style]}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh && online ? <Refresh onRefresh={onRefresh} /> : undefined}
      >
        {children}
      </ScrollView>
      {footer && <View style={[styles.footer, { paddingBottom: space.md + bottom }]}>{footer}</View>}
    </KeyboardAvoidingView>
  )
}

/** Spins only for a pull, not whenever something loads in the background. */
export function Refresh({ onRefresh, ...props }: { onRefresh: () => Promise<unknown> }) {
  const [refreshing, setRefreshing] = useState(false)
  return (
    <RefreshControl
      {...props}
      refreshing={refreshing}
      colors={[colors.primary]}
      onRefresh={() => {
        setRefreshing(true)
        void onRefresh().finally(() => setRefreshing(false))
      }}
    />
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.lg, flexGrow: 1 },
  footer: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
})
