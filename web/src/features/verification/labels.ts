import type { Discrepancy, DiscrepancyCustody, DiscrepancyReason, DiscrepancyResolution } from '@/types/api'

export const REASON_LABELS: Record<DiscrepancyReason, string> = {
  MISSING: 'Missing supplies',
  DAMAGED: 'Damaged supplies',
  INCORRECT_ITEM: 'Incorrect item category',
  PARTIAL_DELIVERY: 'Partial delivery',
  UNEXPECTED_ADDITIONAL: 'Unexpected additional supplies',
  COUNTING: 'Counting discrepancy',
  OTHER: 'Other',
}
export const REASONS = Object.keys(REASON_LABELS) as DiscrepancyReason[]

export const CUSTODY_LABELS: Record<DiscrepancyCustody, string> = {
  AT_SHELTER: 'At the shelter',
  WITH_VOLUNTEER: 'With the volunteer',
  SPLIT: 'Partly at the shelter, partly with the volunteer',
  UNKNOWN: 'Not known',
}
export const CUSTODIES = Object.keys(CUSTODY_LABELS) as DiscrepancyCustody[]

export const DISCREPANCY_STATUS_LABELS: Record<Discrepancy['status'], string> = { OPEN: 'Waiting for a decision', RESOLVED: 'Resolved' }

export const RESOLUTION_LABELS: Record<DiscrepancyResolution, string> = {
  RECOUNT: 'Sent back for a recount',
  QUANTITY_CORRECTED: 'Quantity corrected',
  RETURNED: 'Supplies returned',
  REASSIGNED: 'Sent elsewhere',
}

/** The same check as on the server. The secret part is 256 random bits, so it cannot be guessed from the ID. */
const CODE = /^WARMESH:v1:DEL-[0-9A-Z]{16}:[A-Za-z0-9_-]{43}$/
export const isDeliveryCode = (text: string) => CODE.test(text.trim())
