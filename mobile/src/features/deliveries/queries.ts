import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useCallback, useEffect } from 'react'
import { useAuth } from '@/features/auth/AuthProvider'
import { useAction } from '@/hooks/useAction'
import { ApiError, apiClient, fetchAll, sendStep } from '@/services/apiClient'
import { writeOffline } from '@/services/offlineStore'
import type { Delivery, ReasonedStep, ReportDisruption, VersionedStep } from '@/types/api'
import { deliveryKeys, planKey, volunteerKey } from './keys'
import { isOpen } from './model'

/** Notifications are only a hint, and may be off, so the app also asks by itself while it is open. */
const POLL = 30_000

export function useAvailableDeliveries(enabled = true) {
  return useQuery({
    queryKey: deliveryKeys.available,
    queryFn: ({ signal }) => fetchAll<Delivery>('/deliveries/available', signal),
    refetchInterval: POLL,
    enabled,
  })
}

export interface OwnDeliveries {
  items: Delivery[]
  /** True for stored data, which only has the open deliveries. */
  partial: boolean
}

export function useOwnDeliveries() {
  return useQuery({
    queryKey: deliveryKeys.mine,
    queryFn: async ({ signal }): Promise<OwnDeliveries> => ({
      items: await fetchAll<Delivery>('/deliveries/mine', signal),
      partial: false,
    }),
    refetchInterval: POLL,
  })
}

/** Keeps the open deliveries on the phone, for when there is no connection. */
export function useStoreForOffline() {
  const { state } = useAuth()
  const { data, dataUpdatedAt } = useOwnDeliveries()
  const userId = state.status === 'volunteer' ? state.userId : null
  const name = state.status === 'volunteer' ? state.name : ''
  useEffect(() => {
    if (userId && data && !data.partial) {
      void writeOffline({ userId, name, deliveries: data.items.filter(isOpen), syncedAt: dataUpdatedAt })
    }
  }, [userId, name, data, dataUpdatedAt])
}

/**
 * Puts a delivery that the server has just shown into the list of own deliveries. Waiting for the list to load
 * again would leave it out of what is stored on the phone if the connection goes in the meantime.
 */
function keepOwn(queryClient: QueryClient, delivery: Delivery) {
  if (delivery.status === 'PENDING') return
  queryClient.setQueryData<OwnDeliveries>(
    deliveryKeys.mine,
    (own) => {
      const known = own?.items.find((d) => d.deliveryId === delivery.deliveryId)
      if (!own || (known && known.version >= delivery.version)) return own
      return { ...own, items: [delivery, ...own.items.filter((d) => d !== known)] }
    },
    // The rest of the list is as old as it was.
    { updatedAt: queryClient.getQueryState(deliveryKeys.mine)?.dataUpdatedAt },
  )
}

/** @param poll how often to ask, in milliseconds */
export function useDelivery(deliveryId: string, poll = POLL / 2) {
  const queryClient = useQueryClient()
  const known = () =>
    queryClient.getQueryData<OwnDeliveries>(deliveryKeys.mine)?.items.find((d) => d.deliveryId === deliveryId) ??
    queryClient.getQueryData<Delivery[]>(deliveryKeys.available)?.find((d) => d.deliveryId === deliveryId)
  return useQuery({
    queryKey: deliveryKeys.one(deliveryId),
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<Delivery>(`/deliveries/${deliveryId}`, { signal })
      keepOwn(queryClient, data)
      const before = queryClient.getQueryData<Delivery>(deliveryKeys.one(deliveryId))
      // Somebody else moved it on, which can also change what the volunteer may claim.
      if (before && before.status !== data.status) void queryClient.invalidateQueries({ queryKey: volunteerKey })
      return data
    },
    initialData: known,
    initialDataUpdatedAt: () =>
      Math.max(
        queryClient.getQueryState(deliveryKeys.mine)?.dataUpdatedAt ?? 0,
        queryClient.getQueryState(deliveryKeys.available)?.dataUpdatedAt ?? 0,
      ),
    refetchInterval: poll,
  })
}

/** Loads everything about deliveries again, including what their volunteer may claim. */
export function refreshDeliveries(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: deliveryKeys.all }),
    queryClient.invalidateQueries({ queryKey: volunteerKey }),
    queryClient.invalidateQueries({ queryKey: ['plans'] }),
  ])
}

/** A step of one delivery. Screens only ever show the delivery the server answered with. */
function useDeliveryStep<B extends object>(deliveryId: string, step: string) {
  const queryClient = useQueryClient()
  const { run, ...state } = useAction<B, Delivery>(
    (body, key) => sendStep<Delivery>(`/deliveries/${deliveryId}/${step}`, body, key),
    () => void refreshDeliveries(queryClient),
  )
  return {
    ...state,
    run: useCallback(
      async (body: B) => {
        const delivery = await run(body)
        if (delivery) confirmed(queryClient, delivery)
        return delivery
      },
      [run, queryClient],
    ),
  }
}

function confirmed(queryClient: QueryClient, delivery: Delivery) {
  queryClient.setQueryData(deliveryKeys.one(delivery.deliveryId), delivery)
  keepOwn(queryClient, delivery)
  void refreshDeliveries(queryClient)
}

export const useArrival = (deliveryId: string) => useDeliveryStep<VersionedStep>(deliveryId, 'arrived')
export const useCancellation = (deliveryId: string) => useDeliveryStep<ReasonedStep>(deliveryId, 'cancel')
export const useDisruption = (deliveryId: string) => useDeliveryStep<ReportDisruption>(deliveryId, 'report-disruption')

/** The server's reasons why a delivery that was on the screen can no longer be claimed by anybody here. */
const GONE = ['DELIVERY_UNAVAILABLE', 'NOT_FOUND']

/**
 * Claims an order. Only the server decides who gets it. If its answer is lost, this looks at the delivery
 * before anything is sent again.
 */
export function useClaim(deliveryId: string) {
  const queryClient = useQueryClient()
  const { run, ...state } = useAction<VersionedStep, Delivery>(
    async (body, key) => {
      try {
        return await sendStep<Delivery>(`/deliveries/${deliveryId}/claim`, body, key)
      } catch (error) {
        if (!(error instanceof ApiError && error.uncertain)) throw error
        const { data } = await apiClient.get<Delivery>(`/deliveries/${deliveryId}`, { timeout: 10_000 })
        // The contact is only shown to whoever has the delivery.
        if (data.status === 'CLAIMED') return data
        throw error
      }
    },
    (error) => {
      if (GONE.includes(error.code)) {
        queryClient.setQueryData<Delivery[]>(deliveryKeys.available, (list) =>
          list?.filter((d) => d.deliveryId !== deliveryId),
        )
      }
      void refreshDeliveries(queryClient)
    },
  )
  return {
    ...state,
    gone: state.error !== null && GONE.includes(state.error.code),
    run: useCallback(
      async (body: VersionedStep) => {
        const delivery = await run(body)
        if (delivery) confirmed(queryClient, delivery)
        return delivery
      },
      [run, queryClient],
    ),
  }
}

export { planKey }
