import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useEffect, useRef } from 'react'
import { useAuth } from '@/features/auth/AuthProvider'
import { refreshDeliveries } from '@/features/deliveries/queries'
import { loadNotifications, registerDevice, targetOf } from './push'

/**
 * Registers this phone, and reacts to notifications: their arrival loads the data again, and tapping one
 * opens its screen. Neither ever changes a delivery.
 */
export function useNotifications() {
  const { state, reload } = useAuth()
  const router = useRouter()
  const queryClient = useQueryClient()
  const opened = useRef<string | null>(null)
  const status = state.status
  const online = status === 'applicant' || (status === 'volunteer' && state.verified)

  useEffect(() => {
    // Also refreshes the token, which Android can change.
    if (online) void registerDevice(false).catch(() => {})
  }, [online])

  useEffect(() => {
    if (status !== 'volunteer' && status !== 'applicant') return undefined
    let stop = false
    const subscriptions: { remove: () => void }[] = []
    void loadNotifications().then(async (notifications) => {
      if (!notifications || stop) return
      const refresh = () => void (status === 'volunteer' ? refreshDeliveries(queryClient) : reload())
      const open = (response: { notification: { request: { identifier: string; content: { data?: unknown } } } }) => {
        const { identifier, content } = response.notification.request
        if (opened.current === identifier) return
        opened.current = identifier
        refresh()
        const target = targetOf(content.data)
        if (target && status === 'volunteer') router.push(target)
      }
      notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      })
      subscriptions.push(
        notifications.addNotificationReceivedListener(refresh),
        notifications.addNotificationResponseReceivedListener(open),
      )
      // The one that started the app, if any.
      const first = await notifications.getLastNotificationResponseAsync()
      if (first && !stop) {
        open(first)
        await notifications.clearLastNotificationResponseAsync()
      }
    })
    return () => {
      stop = true
      subscriptions.forEach((subscription) => subscription.remove())
    }
  }, [status, queryClient, reload, router])
}
