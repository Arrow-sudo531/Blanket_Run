import { Stack, useFocusEffect, useRouter } from 'expo-router'
import { PackageX } from 'lucide-react-native'
import { useCallback, type ReactNode } from 'react'
import { Screen } from '@/components/common/Screen'
import { EmptyState, QueryView } from '@/components/common/States'
import { useDelivery } from '@/features/deliveries/queries'
import { screenFor } from '@/features/deliveries/model'
import { ApiError } from '@/services/apiClient'
import type { Delivery, DeliveryStatus } from '@/types/api'

interface DeliveryStageProps {
  deliveryId: string
  title: string
  /** The states this screen is for. In another one, the delivery's own screen takes over. */
  states: DeliveryStatus[]
  /** A form on top of a stage's screen. It closes when the state changes, and the screen below moves on. */
  form?: boolean
  /** How often to ask the server, in milliseconds, for screens where somebody waits for an answer. */
  poll?: number
  children: (delivery: Delivery, refresh: () => Promise<unknown>, syncedAt: number) => ReactNode
}

/**
 * Loads a delivery, and follows it to the right screen when its state changes on the server, whoever caused
 * that. Screens do not navigate after a step themselves, or there would be two copies to go back through.
 */
export function DeliveryStage({ deliveryId, title, states, form = false, poll, children }: DeliveryStageProps) {
  const router = useRouter()
  const query = useDelivery(deliveryId, poll)
  const status = query.data?.status
  const moved = status !== undefined && !states.includes(status)
  useFocusEffect(
    useCallback(() => {
      if (!moved) return
      if (form && router.canGoBack()) router.back()
      else router.replace(screenFor({ deliveryId, status }))
    }, [moved, form, router, deliveryId, status]),
  )
  const header = <Stack.Screen options={{ title }} />
  if (query.error instanceof ApiError && [403, 404].includes(query.error.status)) {
    return (
      <Screen>
        {header}
        <EmptyState
          icon={PackageX}
          title="No longer available"
          action={{ label: 'See other deliveries', onPress: () => router.dismissTo('/deliveries') }}
        >
          This delivery is no longer open to you. Another volunteer may have claimed it.
        </EmptyState>
      </Screen>
    )
  }
  if (moved) return header
  if (!query.data) {
    return (
      <Screen>
        {header}
        <QueryView query={query}>{() => null}</QueryView>
      </Screen>
    )
  }
  return (
    <>
      {header}
      {children(query.data, query.refetch, query.dataUpdatedAt)}
    </>
  )
}
