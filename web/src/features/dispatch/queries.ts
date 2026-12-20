import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { RECORDS, useRecordMutation, type Keyed } from '@/features/records'
import type { HistoryFilters } from '@/features/shelters/api'
import type { CreateDelivery, ProposeReallocation, RegisterVolunteer, UpdateDelivery, UpdateVolunteer } from '@/types/api'
import { dispatchApi, type DeliveryFilters, type StepBody, type StepName } from './api'

/** Volunteers and shelters move deliveries on from their own devices. */
const refetchInterval = 30_000

export const useDispatchSummary = () =>
  useQuery({ queryKey: [RECORDS, 'dispatchSummary'], queryFn: ({ signal }) => dispatchApi.summary(signal), refetchInterval })

export const useDeliveries = (filters: DeliveryFilters = {}) =>
  useQuery({
    queryKey: [RECORDS, 'deliveries', filters],
    queryFn: ({ signal }) => dispatchApi.deliveries(filters, signal),
    placeholderData: keepPreviousData,
    refetchInterval,
  })

export const useDelivery = (id: string) =>
  useQuery({ queryKey: [RECORDS, 'delivery', id], queryFn: ({ signal }) => dispatchApi.delivery(id, signal), refetchInterval })

export const useDeliveryHistory = (id: string) =>
  useQuery({ queryKey: [RECORDS, 'deliveryHistory', id], queryFn: ({ signal }) => dispatchApi.deliveryHistory(id, signal) })

export const useVolunteers = () =>
  useQuery({ queryKey: [RECORDS, 'volunteers'], queryFn: ({ signal }) => dispatchApi.volunteers(signal) })

/** The plans for one delivery, or all of them. */
export const useReallocationPlans = (deliveryId?: string) =>
  useQuery({ queryKey: [RECORDS, 'reallocationPlans', deliveryId], queryFn: ({ signal }) => dispatchApi.plans(deliveryId, signal) })

export const useDispatchHistory = (filters: HistoryFilters) =>
  useQuery({
    queryKey: [RECORDS, 'dispatchHistory', filters],
    queryFn: ({ signal }) => dispatchApi.history(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useRecentDispatchHistory = (limit: number) =>
  useQuery({ queryKey: [RECORDS, 'recentDispatchHistory', limit], queryFn: ({ signal }) => dispatchApi.recentHistory(limit, signal) })

export const useCreateDelivery = () =>
  useRecordMutation(({ body, key }: Keyed<CreateDelivery>) => dispatchApi.create(body, key))

export const useUpdateDelivery = () =>
  useRecordMutation(({ id, body }: { id: string; body: UpdateDelivery }) => dispatchApi.update(id, body))

export const useDeliveryStep = () =>
  useRecordMutation(({ id, step, body, key }: Keyed<StepBody> & { id: string; step: StepName }) => dispatchApi.step(id, step, body, key))

export const useRegisterVolunteer = () =>
  useRecordMutation(({ body, key }: Keyed<RegisterVolunteer>) => dispatchApi.registerVolunteer(body, key))

export const useUpdateVolunteer = () =>
  useRecordMutation(({ id, body }: { id: string; body: UpdateVolunteer }) => dispatchApi.updateVolunteer(id, body))

export const useProposeReallocation = () =>
  useRecordMutation(({ body, key }: Keyed<ProposeReallocation>) => dispatchApi.propose(body, key))

export const useWithdrawPlan = () =>
  useRecordMutation(({ id, version, key }: { id: string; version: number; key: string }) => dispatchApi.withdraw(id, version, key))
