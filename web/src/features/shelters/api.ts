import { idempotent } from '@/features/records'
import { apiClient, fetchAll } from '@/services/apiClient'
import type {
  AuditAction,
  AuditEvent,
  CancelSupplyRequest,
  CreateSupplyRequests,
  DemandOverview,
  Page,
  ReportLowerNeed,
  ReportOccupancy,
  ReportShelterStock,
  RequestSummary,
  Shelter,
  ShelterManager,
  ShelterStock,
  ShelterSummary,
  SupplyRequest,
  SupplyRequestBatch,
  UpdateShelter,
  UpdateSupplyRequest,
} from '@/types/api'

export interface RequestFilters {
  shelterId?: string
  /** ISO instants that limit the creation time */
  from?: string
  to?: string
}

export interface HistoryFilters {
  action?: AuditAction
  /** ISO instants */
  from?: string
  to?: string
}

const shelterPath = (id: string, part = '') => `/shelters/${encodeURIComponent(id)}${part}`
const requestPath = (id: string, part = '') => `/requests/${encodeURIComponent(id)}${part}`

export const shelterApi = {
  shelters: async (signal?: AbortSignal) => (await fetchAll<Shelter>('/shelters', {}, signal)).items,
  summary: async (signal?: AbortSignal) => (await apiClient.get<ShelterSummary>('/shelters/summary', { signal })).data,
  shelter: async (id: string, signal?: AbortSignal) => (await apiClient.get<Shelter>(shelterPath(id), { signal })).data,
  update: async (id: string, body: UpdateShelter) => (await apiClient.patch<Shelter>(shelterPath(id), body)).data,
  reportOccupancy: async (id: string, body: ReportOccupancy) =>
    (await apiClient.patch<Shelter>(shelterPath(id, '/occupancy'), body)).data,
  reportStock: async (id: string, body: ReportShelterStock) =>
    (await apiClient.patch<ShelterStock>(shelterPath(id, '/stock'), body)).data,
  managers: async (signal?: AbortSignal) =>
    (await apiClient.get<Page<ShelterManager>>('/shelter-managers', { signal })).data.items,
  /** An empty shelter ID removes the link. */
  linkManager: async (userId: string, shelterId: string) =>
    (await apiClient.patch<ShelterManager>(`/shelter-managers/${encodeURIComponent(userId)}`, { shelterId })).data,
  /** Events about one shelter, or about all of them when there is no ID (administrators only). */
  history: (id: string | undefined, filters: HistoryFilters, signal?: AbortSignal) =>
    id
      ? fetchAll<AuditEvent>(shelterPath(id, '/history'), { ...filters }, signal)
      : fetchAll<AuditEvent>('/audit-events', { ...filters, entityType: 'SHELTER_APPLICATION,SHELTER,SHELTER_REQUEST' }, signal),
  recentHistory: async (id: string, limit: number, signal?: AbortSignal) =>
    (await apiClient.get<Page<AuditEvent>>(shelterPath(id, '/history'), { params: { limit }, signal })).data.items,

  requests: (filters: RequestFilters, signal?: AbortSignal) => fetchAll<SupplyRequest>('/requests', { ...filters }, signal),
  requestSummary: async (signal?: AbortSignal) => (await apiClient.get<RequestSummary>('/requests/summary', { signal })).data,
  request: async (id: string, signal?: AbortSignal) => (await apiClient.get<SupplyRequest>(requestPath(id), { signal })).data,
  requestHistory: async (id: string, signal?: AbortSignal) =>
    (await fetchAll<AuditEvent>(requestPath(id, '/history'), {}, signal)).items,
  createRequests: async (body: CreateSupplyRequests, key: string) =>
    (await apiClient.post<SupplyRequestBatch>('/requests', body, idempotent(key))).data,
  updateRequest: async (id: string, body: UpdateSupplyRequest) =>
    (await apiClient.patch<SupplyRequest>(requestPath(id), body)).data,
  cancelRequest: async (id: string, body: CancelSupplyRequest, key: string) =>
    (await apiClient.post<SupplyRequest>(requestPath(id, '/cancel'), body, idempotent(key))).data,

  reportLowerNeed: async (id: string, body: ReportLowerNeed, key: string) =>
    (await apiClient.post<SupplyRequest>(requestPath(id, '/report-lower-need'), body, idempotent(key))).data,

  demand: async (signal?: AbortSignal) => (await apiClient.get<DemandOverview>('/demand/overview', { signal })).data,
}
