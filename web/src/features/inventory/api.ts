import { idempotent } from '@/features/records'
import { apiClient, fetchAll } from '@/services/apiClient'
import type {
  AdjustInventory,
  AuditAction,
  AuditEvent,
  Centre,
  CentreInventory,
  CreateCentre,
  Donation,
  Health,
  InventoryItem,
  InventorySummary,
  Page,
  RegisterDonation,
  UpdateCentre,
} from '@/types/api'

export interface DonationFilters {
  centreId?: string
  itemType?: string
  from?: string
  to?: string
}

export interface AuditFilters {
  action?: AuditAction
  /** ISO instants */
  from?: string
  to?: string
}

/** Shelters have a history of their own. */
const INVENTORY_ENTITIES = 'DONATION,INVENTORY,COLLECTION_CENTRE'

export const inventoryApi = {
  health: async () => (await apiClient.get<Health>('/health')).data,
  summary: async (signal?: AbortSignal) =>
    (await apiClient.get<InventorySummary>('/inventory/summary', { signal })).data,
  stock: async (signal?: AbortSignal) =>
    (await apiClient.get<Page<InventoryItem>>('/inventory', { signal })).data.items,
  centreInventory: async (centreId: string, signal?: AbortSignal) =>
    (await apiClient.get<CentreInventory>(`/inventory/${encodeURIComponent(centreId)}`, { signal })).data,
  adjust: async (body: AdjustInventory, key: string) =>
    (await apiClient.post<InventoryItem>('/inventory/adjustments', body, idempotent(key))).data,

  centres: async (signal?: AbortSignal) => (await fetchAll<Centre>('/centres', {}, signal)).items,
  createCentre: async (body: CreateCentre, key: string) =>
    (await apiClient.post<Centre>('/centres', body, idempotent(key))).data,
  updateCentre: async (centreId: string, body: UpdateCentre) =>
    (await apiClient.patch<Centre>(`/centres/${encodeURIComponent(centreId)}`, body)).data,

  donations: (filters: DonationFilters, signal?: AbortSignal) =>
    fetchAll<Donation>('/donations', { ...filters }, signal),
  recentDonations: async (limit: number, signal?: AbortSignal) =>
    (await apiClient.get<Page<Donation>>('/donations', { params: { limit }, signal })).data.items,
  registerDonation: async (body: RegisterDonation, key: string) =>
    (await apiClient.post<Donation>('/donations', body, idempotent(key))).data,

  auditEvents: (filters: AuditFilters, signal?: AbortSignal) =>
    fetchAll<AuditEvent>('/audit-events', { ...filters, entityType: INVENTORY_ENTITIES }, signal),
  recentAuditEvents: async (limit: number, signal?: AbortSignal) =>
    (await apiClient.get<Page<AuditEvent>>('/audit-events', { params: { limit, entityType: INVENTORY_ENTITIES }, signal })).data.items,
}
