import type { ReactNode } from 'react'
import { Modal, Pressable, StyleSheet, View } from 'react-native'
import { colors, radius, space } from '@/theme'
import { AppText } from './AppText'
import { Button } from './Button'

interface ConfirmDialogProps {
  open: boolean
  title: string
  children: ReactNode
  confirm: string
  cancel?: string
  destructive?: boolean
  onConfirm: () => void
  onClose: () => void
}

/** Closes with Android's back button too. */
export function ConfirmDialog({ open, title, children, confirm, cancel = 'Go back', destructive, onConfirm, onClose }: ConfirmDialogProps) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.centre}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} importantForAccessibility="no" />
        <View style={styles.dialog} accessibilityViewIsModal>
          <AppText variant="title">{title}</AppText>
          {typeof children === 'string' ? <AppText color={colors.muted}>{children}</AppText> : children}
          <View style={styles.actions}>
            <Button label={confirm} variant={destructive ? 'destructive' : 'primary'} onPress={onConfirm} />
            <Button label={cancel} variant="plain" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  centre: { flex: 1, justifyContent: 'center', padding: space.xl, backgroundColor: colors.scrim },
  dialog: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.xl, gap: space.md },
  actions: { gap: space.xs, marginTop: space.sm },
})
