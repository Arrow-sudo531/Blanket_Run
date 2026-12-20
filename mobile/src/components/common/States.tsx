import type { UseQueryResult } from '@tanstack/react-query'
import type { LucideIcon } from 'lucide-react-native'
import { useEffect, useRef, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native'
import { useOnline } from '@/hooks/useOnline'
import { colors, radius, space } from '@/theme'
import { AppText } from './AppText'
import { Button } from './Button'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  children: string
  action?: { label: string; onPress: () => void }
}

export function EmptyState({ icon: Icon, title, children, action }: EmptyStateProps) {
  return (
    <View style={styles.empty}>
      <Icon size={32} color={colors.muted} />
      <AppText variant="heading" style={styles.centred}>
        {title}
      </AppText>
      <AppText color={colors.muted} style={styles.centred}>
        {children}
      </AppText>
      {action && <Button variant="secondary" label={action.label} onPress={action.onPress} style={styles.action} />}
    </View>
  )
}

/** Stands where the content will be. */
export function Skeleton({ rows = 3, height = 120 }: { rows?: number; height?: number }) {
  const opacity = useRef(new Animated.Value(1)).current
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    )
    let gone = false
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!reduced && !gone) pulse.start()
    })
    return () => {
      gone = true
      pulse.stop()
    }
  }, [opacity])
  return (
    <Animated.View style={[styles.skeleton, { opacity }]} accessible accessibilityLabel="Loading" accessibilityState={{ busy: true }}>
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={[styles.block, { height }]} />
      ))}
    </Animated.View>
  )
}

interface QueryViewProps<T> {
  query: UseQueryResult<T>
  skeleton?: ReactNode
  children: (data: T) => ReactNode
}

/** Shows the data as soon as there is any, also when loading it again failed. */
export function QueryView<T>({ query, skeleton, children }: QueryViewProps<T>) {
  const online = useOnline()
  if (query.data !== undefined) return children(query.data)
  const retry = { label: 'Try again', onPress: () => void query.refetch() }
  if (query.error) {
    return (
      <View style={styles.empty}>
        <AppText style={styles.centred}>{query.error.message}</AppText>
        <Button variant="secondary" {...retry} style={styles.action} />
      </View>
    )
  }
  if (!online) {
    return (
      <View style={styles.empty}>
        <AppText style={styles.centred}>This needs a connection. It loads by itself once you are online.</AppText>
      </View>
    )
  }
  return skeleton ?? <Skeleton />
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl, paddingHorizontal: space.lg },
  centred: { textAlign: 'center' },
  action: { marginTop: space.sm, alignSelf: 'stretch' },
  skeleton: { gap: space.md },
  block: { borderRadius: radius.lg, backgroundColor: colors.border },
})
