import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { RECORDS, useRecordMutation, type Keyed } from '@/features/records'
import type { AdjustInventory, CreateCentre, RegisterDonation, UpdateCentre } from '@/types/api'
import { inventoryApi, type AuditFilters, type DonationFilters } from './api'

export const useSummary = () =>
  useQuery({ queryKey: [RECORDS, 'summary'], queryFn: ({ signal }) => inventoryApi.summary(signal) })

export const useStock = () =>
  useQuery({ queryKey: [RECORDS, 'stock'], queryFn: ({ signal }) => inventoryApi.stock(signal) })

export const useCentres = () =>
  useQuery({ queryKey: [RECORDS, 'centres'], queryFn: ({ signal }) => inventoryApi.centres(signal) })

export const useCentreInventory = (centreId: string) =>
  useQuery({
    queryKey: [RECORDS, 'centreInventory', centreId],
    queryFn: ({ signal }) => inventoryApi.centreInventory(centreId, signal),
  })

export const useDonations = (filters: DonationFilters) =>
  useQuery({
    queryKey: [RECORDS, 'donations', filters],
    queryFn: ({ signal }) => inventoryApi.donations(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useRecentDonations = (limit: number) =>
  useQuery({
    queryKey: [RECORDS, 'recentDonations', limit],
    queryFn: ({ signal }) => inventoryApi.recentDonations(limit, signal),
  })

export const useAuditEvents = (filters: AuditFilters) =>
  useQuery({
    queryKey: [RECORDS, 'audit', filters],
    queryFn: ({ signal }) => inventoryApi.auditEvents(filters, signal),
    placeholderData: keepPreviousData,
  })

export const useRecentAuditEvents = (limit: number) =>
  useQuery({
    queryKey: [RECORDS, 'recentAudit', limit],
    queryFn: ({ signal }) => inventoryApi.recentAuditEvents(limit, signal),
  })

export const useHealth = () => useQuery({ queryKey: ['health'], queryFn: inventoryApi.health, retry: false })

export const useRegisterDonation = () =>
  useRecordMutation(({ body, key }: Keyed<RegisterDonation>) => inventoryApi.registerDonation(body, key))

export const useAdjustStock = () =>
  useRecordMutation(({ body, key }: Keyed<AdjustInventory>) => inventoryApi.adjust(body, key))

export const useCreateCentre = () =>
  useRecordMutation(({ body, key }: Keyed<CreateCentre>) => inventoryApi.createCentre(body, key))

export const useUpdateCentre = () =>
  useRecordMutation(({ centreId, body }: { centreId: string; body: UpdateCentre }) => inventoryApi.updateCentre(centreId, body))
