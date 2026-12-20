import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { RECORDS, useRecordMutation, type Keyed } from '@/features/records'
import type {
  CancelSupplyRequest,
  CreateSupplyRequests,
  ReportLowerNeed,
  ReportOccupancy,
  ReportShelterStock,
  UpdateShelter,
  UpdateSupplyRequest,
} from '@/types/api'
import { shelterApi, type HistoryFilters, type RequestFilters } from './api'

export const useShelters = (enabled = true) =>
  useQuery({ queryKey: [RECORDS, 'shelters'], queryFn: ({ signal }) => shelterApi.shelters(signal), enabled })

export const useShelterSummary = () =>
  useQuery({ queryKey: [RECORDS, 'shelterSummary'], queryFn: ({ signal }) => shelterApi.summary(signal) })

export const useShelter = (shelterId: string) =>
  useQuery({ queryKey: [RECORDS, 'shelter', shelterId], queryFn: ({ signal }) => shelterApi.shelter(shelterId, signal) })

export const useShelterManagers = () =>
  useQuery({ queryKey: [RECORDS, 'shelterManagers'], queryFn: ({ signal }) => shelterApi.managers(signal) })

export const useShelterHistory = (shelterId: string | undefined, filters: HistoryFilters) =>
  useQuery({
    queryKey: [RECORDS, 'shelterHistory', shelterId, filters],
    queryFn: ({ signal }) => shelterApi.history(shelterId, filters, signal),
    placeholderData: keepPreviousData,
  })

export const useRecentShelterHistory = (shelterId: string, limit: number) =>
  useQuery({
    queryKey: [RECORDS, 'recentShelterHistory', shelterId, limit],
    queryFn: ({ signal }) => shelterApi.recentHistory(shelterId, limit, signal),
  })

/** Shelter managers get only their own shelter's requests, whatever the filter says. */
export const useRequests = (filters: RequestFilters = {}) =>
  useQuery({
    queryKey: [RECORDS, 'requests', filters],
    queryFn: ({ signal }) => shelterApi.requests(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useRequestSummary = () =>
  useQuery({ queryKey: [RECORDS, 'requestSummary'], queryFn: ({ signal }) => shelterApi.requestSummary(signal) })

export const useRequest = (requestId: string) =>
  useQuery({ queryKey: [RECORDS, 'request', requestId], queryFn: ({ signal }) => shelterApi.request(requestId, signal) })

export const useRequestHistory = (requestId: string) =>
  useQuery({
    queryKey: [RECORDS, 'requestHistory', requestId],
    queryFn: ({ signal }) => shelterApi.requestHistory(requestId, signal),
  })

export const useDemand = () =>
  useQuery({ queryKey: [RECORDS, 'demand'], queryFn: ({ signal }) => shelterApi.demand(signal) })

export const useUpdateShelter = () =>
  useRecordMutation(({ id, body }: { id: string; body: UpdateShelter }) => shelterApi.update(id, body))

export const useLinkManager = () =>
  useRecordMutation(({ userId, shelterId }: { userId: string; shelterId: string }) => shelterApi.linkManager(userId, shelterId))

export const useReportOccupancy = () =>
  useRecordMutation(({ id, body }: { id: string; body: ReportOccupancy }) => shelterApi.reportOccupancy(id, body))

export const useReportStock = () =>
  useRecordMutation(({ id, body }: { id: string; body: ReportShelterStock }) => shelterApi.reportStock(id, body))

export const useCreateRequests = () =>
  useRecordMutation(({ body, key }: Keyed<CreateSupplyRequests>) => shelterApi.createRequests(body, key))

export const useUpdateRequest = () =>
  useRecordMutation(({ id, body }: { id: string; body: UpdateSupplyRequest }) => shelterApi.updateRequest(id, body))

export const useReportLowerNeed = () =>
  useRecordMutation(({ id, body, key }: Keyed<ReportLowerNeed> & { id: string }) => shelterApi.reportLowerNeed(id, body, key))

export const useCancelRequest = () =>
  useRecordMutation(({ id, body, key }: Keyed<CancelSupplyRequest> & { id: string }) => shelterApi.cancelRequest(id, body, key))
