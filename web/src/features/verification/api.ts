import { idempotent } from '@/features/records'
import { apiClient, fetchAll } from '@/services/apiClient'
import type {
  AuditEvent,
  ConfirmReceipt,
  Delivery,
  DeliveryReceipt,
  Discrepancy,
  ReportDiscrepancy,
  ResolveDiscrepancy,
  VerifiableDelivery,
  VerificationSummary,
} from '@/types/api'

export interface DateFilters {
  /** ISO instants */
  from?: string
  to?: string
}

const discrepancyPath = (id: string) => `/verification/discrepancies/${encodeURIComponent(id)}`

/** The code is only ever sent in a body, so that it does not end up in an address or a log. */
export const verificationApi = {
  validate: async (verificationCode: string) =>
    (await apiClient.post<VerifiableDelivery>('/verification/validate', { verificationCode })).data,
  confirm: async (body: ConfirmReceipt, key: string) =>
    (await apiClient.post<DeliveryReceipt>('/verification/confirm', body, idempotent(key))).data,
  report: async (body: ReportDiscrepancy, key: string) =>
    (await apiClient.post<Discrepancy>('/verification/discrepancies', body, idempotent(key))).data,

  receipts: (filters: DateFilters, signal?: AbortSignal) => fetchAll<DeliveryReceipt>('/verification/receipts', { ...filters }, signal),
  receipt: async (deliveryId: string, signal?: AbortSignal) =>
    (await apiClient.get<DeliveryReceipt>(`/verification/receipts/${encodeURIComponent(deliveryId)}`, { signal })).data,

  summary: async (signal?: AbortSignal) => (await apiClient.get<VerificationSummary>('/verification/summary', { signal })).data,
  awaiting: async (signal?: AbortSignal) =>
    (await fetchAll<Delivery>('/deliveries', { status: 'AWAITING_VERIFICATION' }, signal)).items,
  discrepancies: async (signal?: AbortSignal) => (await fetchAll<Discrepancy>('/verification/discrepancies', {}, signal)).items,
  discrepancy: async (id: string) => (await apiClient.get<Discrepancy>(discrepancyPath(id))).data,
  resolve: async (id: string, body: ResolveDiscrepancy) => (await apiClient.patch<Discrepancy>(discrepancyPath(id), body)).data,
  history: (filters: DateFilters & { action?: string }, signal?: AbortSignal) =>
    fetchAll<AuditEvent>('/audit-events', { ...filters, entityType: 'DELIVERY' }, signal),
}
