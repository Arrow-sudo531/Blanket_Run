import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { VERIFICATION_ACTIONS } from '@/features/audit/labels'
import { RECORDS, useRecordMutation, type Keyed } from '@/features/records'
import type { AuditAction, ConfirmReceipt, ReportDiscrepancy, ResolveDiscrepancy } from '@/types/api'
import { verificationApi, type DateFilters } from './api'

/** Handovers happen on other people's devices, so pages about them look again while they are open. */
const refetchInterval = 15_000

export const useReceipts = (filters: DateFilters = {}) =>
  useQuery({
    queryKey: [RECORDS, 'receipts', filters],
    queryFn: ({ signal }) => verificationApi.receipts(filters, signal),
    placeholderData: keepPreviousData,
    refetchInterval,
  })

export const useReceipt = (deliveryId: string) =>
  useQuery({ queryKey: [RECORDS, 'receipt', deliveryId], queryFn: ({ signal }) => verificationApi.receipt(deliveryId, signal) })

export const useVerificationSummary = () =>
  useQuery({ queryKey: [RECORDS, 'verificationSummary'], queryFn: ({ signal }) => verificationApi.summary(signal), refetchInterval })

export const useAwaitingVerification = () =>
  useQuery({ queryKey: [RECORDS, 'awaitingVerification'], queryFn: ({ signal }) => verificationApi.awaiting(signal), refetchInterval })

export const useDiscrepancies = () =>
  useQuery({ queryKey: [RECORDS, 'discrepancies'], queryFn: ({ signal }) => verificationApi.discrepancies(signal), refetchInterval })

/** The audit events of verifications only. */
export const useVerificationHistory = (filters: DateFilters & { action?: AuditAction }) =>
  useQuery({
    queryKey: [RECORDS, 'verificationHistory', filters],
    queryFn: ({ signal }) => verificationApi.history(filters, signal),
    select: ({ items, truncated }) => ({ items: items.filter(({ action }) => VERIFICATION_ACTIONS.includes(action)), truncated }),
    placeholderData: keepPreviousData,
  })

export const useConfirmReceipt = () => useRecordMutation(({ body, key }: Keyed<ConfirmReceipt>) => verificationApi.confirm(body, key))

export const useReportDiscrepancy = () => useRecordMutation(({ body, key }: Keyed<ReportDiscrepancy>) => verificationApi.report(body, key))

export const useResolveDiscrepancy = () =>
  useRecordMutation(({ id, body }: { id: string; body: ResolveDiscrepancy }) => verificationApi.resolve(id, body))
