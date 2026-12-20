import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText } from '@/components/common/AppText'
import { Button } from '@/components/common/Button'
import { Logo } from '@/components/common/Logo'
import { colors, space } from '@/theme'

interface ProblemScreenProps {
  title: string
  message: string
  retry?: () => Promise<void>
  signOut?: () => Promise<void>
}

/** Instead of the app, when it cannot be used at all. */
export function ProblemScreen({ title, message, retry, signOut }: ProblemScreenProps) {
  const insets = useSafeAreaInsets()
  const [busy, setBusy] = useState(false)
  return (
    <View style={[styles.screen, { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.xl }]}>
      <Logo color={colors.text} />
      <View style={styles.text}>
        <AppText variant="display">{title}</AppText>
        <AppText color={colors.muted}>{message}</AppText>
      </View>
      {retry && (
        <Button
          label="Try again"
          busy={busy}
          onPress={() => {
            setBusy(true)
            void retry().finally(() => setBusy(false))
          }}
        />
      )}
      {signOut && <Button label="Sign out" variant="secondary" onPress={() => void signOut()} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: space.xl, gap: space.lg, backgroundColor: colors.background },
  text: { flex: 1, justifyContent: 'center', gap: space.md },
})
