import { idempotent } from '@/features/records'
import { apiClient, fetchAll } from '@/services/apiClient'
import type {
  AuditEvent,
  CreateDelivery,
  Delivery,
  DispatchSummary,
  Page,
  ProposeReallocation,
  ReallocationPlan,
  RegisterVolunteer,
  UpdateDelivery,
  UpdateVolunteer,
  Volunteer,
} from '@/types/api'
import type { HistoryFilters } from '@/features/shelters/api'

export interface DeliveryFilters {
  requestId?: string
  volunteerId?: string
  /** ISO instants that limit the creation time */
  from?: string
  to?: string
}

/** The steps an administrator can take, named like their endpoints. */
export type StepName = 'cancel' | 'confirm-pickup' | 'confirm-return' | 'report-disruption' | 'resolve'

export interface StepBody {
  version: number
  reason?: string
  quantityCollected?: number
  quantityReturned?: number
}

const DISPATCH_ENTITIES = 'DELIVERY,VOLUNTEER'
const deliveryPath = (id: string, part = '') => `/deliveries/${encodeURIComponent(id)}${part}`
const planPath = (id: string, part = '') => `/reallocation-plans/${encodeURIComponent(id)}${part}`

export const dispatchApi = {
  summary: async (signal?: AbortSignal) => (await apiClient.get<DispatchSummary>('/dispatch/summary', { signal })).data,

  deliveries: (filters: DeliveryFilters, signal?: AbortSignal) => fetchAll<Delivery>('/deliveries', { ...filters }, signal),
  delivery: async (id: string, signal?: AbortSignal) => (await apiClient.get<Delivery>(deliveryPath(id), { signal })).data,
  deliveryHistory: async (id: string, signal?: AbortSignal) =>
    (await fetchAll<AuditEvent>(deliveryPath(id, '/history'), {}, signal)).items,
  create: async (body: CreateDelivery, key: string) =>
    (await apiClient.post<Delivery>('/deliveries', body, idempotent(key))).data,
  update: async (id: string, body: UpdateDelivery) => (await apiClient.patch<Delivery>(deliveryPath(id), body)).data,
  step: async (id: string, step: StepName, body: StepBody, key: string) =>
    (await apiClient.post<Delivery>(deliveryPath(id, `/${step}`), body, idempotent(key))).data,

  volunteers: async (signal?: AbortSignal) => (await fetchAll<Volunteer>('/volunteers', {}, signal)).items,
  volunteer: async (id: string) => (await apiClient.get<Volunteer>(`/volunteers/${encodeURIComponent(id)}`)).data,
  registerVolunteer: async (body: RegisterVolunteer, key: string) =>
    (await apiClient.post<Volunteer>('/volunteers', body, idempotent(key))).data,
  updateVolunteer: async (id: string, body: UpdateVolunteer) =>
    (await apiClient.patch<Volunteer>(`/volunteers/${encodeURIComponent(id)}`, body)).data,

  plans: async (deliveryId: string | undefined, signal?: AbortSignal) =>
    (await fetchAll<ReallocationPlan>('/reallocation-plans', { deliveryId }, signal)).items,
  propose: async (body: ProposeReallocation, key: string) =>
    (await apiClient.post<ReallocationPlan>('/reallocation-plans', body, idempotent(key))).data,
  withdraw: async (id: string, version: number, key: string) =>
    (await apiClient.post<ReallocationPlan>(planPath(id, '/withdraw'), { version }, idempotent(key))).data,

  history: (filters: HistoryFilters, signal?: AbortSignal) =>
    fetchAll<AuditEvent>('/audit-events', { ...filters, entityType: DISPATCH_ENTITIES }, signal),
  recentHistory: async (limit: number, signal?: AbortSignal) =>
    (await apiClient.get<Page<AuditEvent>>('/audit-events', { params: { entityType: DISPATCH_ENTITIES, limit }, signal })).data.items,
}
