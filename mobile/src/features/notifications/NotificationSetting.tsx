import { useEffect, useState } from 'react'
import { AppState, Linking, View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { Button } from '@/components/common/Button'
import { colors, space } from '@/theme'
import { pushStatus, registerDevice, turnOffNotifications, type PushStatus } from './push'

const TEXT: Record<PushStatus, string> = {
  unsupported: 'This installation cannot receive notifications. The app checks for changes while it is open.',
  off: 'Off. The app checks for changes only while it is open.',
  blocked: 'Blocked in the settings of your phone.',
  on: 'On. You hear about new deliveries and changes to yours.',
}

export function NotificationSetting() {
  const [status, setStatus] = useState<PushStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const check = () => void pushStatus().then(setStatus)
    check()
    // It can change in the phone's settings, to which the button leads.
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && check())
    return () => subscription.remove()
  }, [])

  async function change(step: () => Promise<PushStatus>) {
    setBusy(true)
    setFailed(false)
    try {
      setStatus(await step())
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ gap: space.md }}>
      <View>
        <AppText variant="strong">Notifications</AppText>
        <AppText variant="small" color={colors.muted}>
          {failed ? 'Notifications could not be set up. Check your connection and try again.' : status ? TEXT[status] : 'Checking…'}
        </AppText>
      </View>
      {status === 'off' && <Button label="Turn on notifications" variant="secondary" busy={busy} onPress={() => void change(() => registerDevice(true))} />}
      {status === 'on' && <Button label="Turn off notifications" variant="secondary" busy={busy} onPress={() => void change(turnOffNotifications)} />}
      {status === 'blocked' && <Button label="Open phone settings" variant="secondary" onPress={() => void Linking.openSettings()} />}
    </View>
  )
}
