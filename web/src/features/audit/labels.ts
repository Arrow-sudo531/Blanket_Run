import { APPROVAL_LABELS, AVAILABILITY_LABELS, VEHICLE_LABELS } from '@/features/dispatch/labels'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { REQUEST_STATUS_LABELS, SHELTER_TYPE_LABELS, URGENCY_LABELS } from '@/features/shelters/labels'
import { REASON_LABELS, RESOLUTION_LABELS } from '@/features/verification/labels'
import type { AuditAction, AuditEvent, DiscrepancyReason, DiscrepancyResolution, ItemType } from '@/types/api'
import { formatDateTime, formatNumber, formatSigned } from '@/utils/format'

export const ACTION_LABELS: Record<AuditAction, string> = {
  DONATION_REGISTERED: 'Donation registered',
  INVENTORY_ADJUSTED: 'Stock adjusted',
  CENTRE_CREATED: 'Centre created',
  CENTRE_UPDATED: 'Centre updated',
  APPLICATION_SUBMITTED: 'Application submitted',
  APPLICATION_APPROVED: 'Application approved',
  APPLICATION_REJECTED: 'Application rejected',
  SHELTER_REGISTERED: 'Shelter registered',
  SHELTER_UPDATED: 'Shelter updated',
  SHELTER_OCCUPANCY_UPDATED: 'Occupancy reported',
  SHELTER_STOCK_UPDATED: 'Supplies updated',
  SHELTER_MANAGER_LINKED: 'Manager linked',
  SHELTER_MANAGER_UNLINKED: 'Manager unlinked',
  REQUEST_CREATED: 'Request created',
  REQUEST_UPDATED: 'Request changed',
  REQUEST_CANCELLED: 'Request cancelled',
  REQUEST_COMMITTED: 'Supplies committed',
  REQUEST_RELEASED: 'Commitment released',
  REQUEST_FULFILLED: 'Supplies received',
  REQUEST_LOWER_NEED_REPORTED: 'Lower need reported',
  DELIVERY_CREATED: 'Delivery created',
  DELIVERY_UPDATED: 'Delivery changed',
  DELIVERY_CLAIMED: 'Delivery claimed',
  DELIVERY_PICKED_UP: 'Pickup confirmed',
  DELIVERY_REVIEW_OPENED: 'Review opened',
  DELIVERY_REVIEW_CLOSED: 'Delivery resumed',
  DELIVERY_ARRIVED: 'Arrival reported',
  DELIVERY_CANCELLED: 'Delivery cancelled',
  DELIVERY_RETURNED: 'Supplies returned',
  DELIVERY_VERIFIED: 'Delivery verified',
  DISCREPANCY_REPORTED: 'Discrepancy reported',
  DISCREPANCY_RESOLVED: 'Discrepancy resolved',
  REALLOCATION_PROPOSED: 'Reallocation proposed',
  REALLOCATION_WITHDRAWN: 'Reallocation withdrawn',
  REALLOCATION_APPLIED: 'Reallocation accepted',
  REALLOCATION_DECLINED: 'Reallocation declined',
  VOLUNTEER_APPLIED: 'Volunteer applied',
  VOLUNTEER_REGISTERED: 'Volunteer registered',
  VOLUNTEER_UPDATED: 'Volunteer updated',
}

export const INVENTORY_ACTIONS: AuditAction[] = ['DONATION_REGISTERED', 'INVENTORY_ADJUSTED', 'CENTRE_CREATED', 'CENTRE_UPDATED']
export const SHELTER_ACTIONS: AuditAction[] = [
  'REQUEST_CREATED',
  'REQUEST_UPDATED',
  'REQUEST_CANCELLED',
  'REQUEST_COMMITTED',
  'REQUEST_RELEASED',
  'REQUEST_FULFILLED',
  'REQUEST_LOWER_NEED_REPORTED',
  'APPLICATION_SUBMITTED',
  'APPLICATION_APPROVED',
  'APPLICATION_REJECTED',
  'SHELTER_REGISTERED',
  'SHELTER_UPDATED',
  'SHELTER_OCCUPANCY_UPDATED',
  'SHELTER_STOCK_UPDATED',
  'SHELTER_MANAGER_LINKED',
  'SHELTER_MANAGER_UNLINKED',
]

export const DISPATCH_ACTIONS = (Object.keys(ACTION_LABELS) as AuditAction[]).filter((action) => /^(DELIVERY|DISCREPANCY|REALLOCATION|VOLUNTEER)_/.test(action))
export const VERIFICATION_ACTIONS: AuditAction[] = ['DELIVERY_ARRIVED', 'DELIVERY_VERIFIED', 'DISCREPANCY_REPORTED', 'DISCREPANCY_RESOLVED']

const FIELD_LABELS: Record<string, string> = {
  requiredCapacity: 'carrying capacity needed',
  pickupInstructions: 'pickup instructions',
  deliveryInstructions: 'delivery instructions',
  vehicleType: 'vehicle',
  carryingCapacity: 'carrying capacity',
  serviceArea: 'service area',
  approvalStatus: 'approval',
  pickupHours: 'pickup hours',
  coordinatorName: 'coordinator',
  contactNumber: 'contact number',
  shelterType: 'type',
  organizationName: 'managing organization',
  postalCode: 'PIN code',
  managerName: 'manager',
  managerEmail: 'manager email',
  deliveryHours: 'delivery hours',
  currentOccupancy: 'occupants',
  expectedOccupancy: 'expected occupants',
  requestedQuantity: 'quantity',
  openQuantity: 'outstanding',
  requiredBy: 'required by',
  ...Object.fromEntries(Object.entries(ITEM_LABELS).map(([type, label]) => [type, label.toLowerCase()])),
}

const VALUE_LABELS: Record<string, string> = {
  ...SHELTER_TYPE_LABELS,
  ...URGENCY_LABELS,
  ...REQUEST_STATUS_LABELS,
  ...VEHICLE_LABELS,
  ...AVAILABILITY_LABELS,
  ...APPROVAL_LABELS,
  ACTIVE: 'Active',
}
const CODED_FIELDS = ['status', 'urgency', 'shelterType', 'priority', 'vehicleType', 'availability', 'approvalStatus']

type Change = { from?: unknown; to?: unknown; redacted?: boolean }

function showValue(field: string, value: unknown): string {
  if (value === null || value === undefined) return 'none'
  if (field === 'requiredBy') return formatDateTime(String(value))
  if (typeof value === 'number' && field !== 'latitude' && field !== 'longitude') return formatNumber(value)
  return CODED_FIELDS.includes(field) ? (VALUE_LABELS[String(value)] ?? String(value)).toLowerCase() : String(value)
}

function describeChanges(changes: unknown, unchanged = 'no change'): string {
  const entries = Object.entries((changes ?? {}) as Record<string, Change>)
  if (entries.length === 0) return unchanged
  return entries
    .map(([field, change]) => {
      const label = FIELD_LABELS[field] ?? field
      return change.redacted ? `${label} changed` : `${label} ${showValue(field, change.from)} → ${showValue(field, change.to)}`
    })
    .join('; ')
}

/** One sentence for an audit event, built from the details each action records. */
export function describeEvent(event: AuditEvent, centreName: (id: string) => string = (id) => id): string {
  const details = event.details as Record<string, unknown>
  const item = ITEM_LABELS[details.itemType as ItemType]?.toLowerCase()
  const shelter = String(details.shelterName)
  const quantity = formatNumber(Number(details.quantity ?? details.requestedQuantity))
  const delivery = `${quantity} ${item} from ${String(details.centreName)} to ${shelter}`
  switch (event.action) {
    case 'DONATION_REGISTERED':
      return `${quantity} ${item} received at ${centreName(String(details.centreId))}`
    case 'INVENTORY_ADJUSTED':
      return `${formatSigned(Number(details.change))} ${item} at ${centreName(String(details.centreId))}: ${String(details.reason)}`
    case 'CENTRE_CREATED':
      return String(details.centreName)
    case 'CENTRE_UPDATED':
      return `${String(details.centreName)}: ${describeChanges(details.changes)}`
    case 'APPLICATION_SUBMITTED':
      return `${shelter}: asked for a shelter account`
    case 'APPLICATION_APPROVED':
      return `${shelter}: the shelter account was activated`
    case 'APPLICATION_REJECTED':
      return `${shelter}: ${String(details.reason)}`
    case 'SHELTER_REGISTERED':
      return `${shelter}: capacity ${formatNumber(Number(details.capacity))}, ${formatNumber(Number(details.currentOccupancy))} occupants`
    case 'SHELTER_UPDATED':
      return `${shelter}: ${describeChanges(details.changes)}`
    case 'SHELTER_OCCUPANCY_UPDATED':
    case 'SHELTER_STOCK_UPDATED':
      return `${shelter}: ${describeChanges(details.changes, 'confirmed without changes')}${details.deliveryId ? ', by a verified delivery' : ''}`
    case 'SHELTER_MANAGER_LINKED':
      return `${shelter}: an account was given access`
    case 'SHELTER_MANAGER_UNLINKED':
      return `${shelter}: an account lost access`
    case 'REQUEST_CREATED':
      return `${quantity} ${item} for ${shelter}, ${URGENCY_LABELS[details.urgency as keyof typeof URGENCY_LABELS]?.toLowerCase()} urgency`
    case 'REQUEST_UPDATED':
      return `${ITEM_LABELS[details.itemType as ItemType]} for ${shelter}: ${describeChanges(details.changes)}`
    case 'REQUEST_CANCELLED':
      return `${quantity} ${item} for ${shelter}${details.reason ? `: ${String(details.reason)}` : ''}`
    case 'REQUEST_COMMITTED':
      return `${quantity} ${item} for ${shelter} are on a claimed delivery`
    case 'REQUEST_RELEASED':
      return `${quantity} ${item} for ${shelter} are outstanding again`
    case 'REQUEST_FULFILLED':
      return `${quantity} ${item} for ${shelter} were received and counted`
    case 'REQUEST_LOWER_NEED_REPORTED':
      return `${shelter} needs only ${quantity} ${item}, but ${formatNumber(Number(details.committed))} are committed: ${String(details.reason)}`
    case 'DELIVERY_CREATED':
      return details.parentDeliveryId ? `${delivery}, by a reallocation` : `${delivery}, offered to volunteers`
    case 'DELIVERY_PICKED_UP':
    case 'DELIVERY_ARRIVED':
      return delivery
    case 'DELIVERY_UPDATED':
      return `${delivery}: ${describeChanges(details.changes)}`
    case 'DELIVERY_CLAIMED':
      return `${delivery}, by ${String(details.volunteerName)}`
    case 'DELIVERY_REVIEW_OPENED':
    case 'DELIVERY_REVIEW_CLOSED':
    case 'DELIVERY_CANCELLED':
      return `${delivery}: ${String(details.reason)}`
    case 'DELIVERY_RETURNED':
      return `${delivery}: ${formatNumber(Number(details.quantityReturned))} came back, ${formatNumber(Number(details.missing))} missing. ${String(details.reason)}`
    case 'DELIVERY_VERIFIED':
      return `${delivery}, received and counted`
    case 'DISCREPANCY_REPORTED':
      return `${delivery}: the shelter counted ${formatNumber(Number(details.reportedQuantity))}. ${REASON_LABELS[details.reason as DiscrepancyReason]}`
    case 'DISCREPANCY_RESOLVED':
      return `${delivery}: ${RESOLUTION_LABELS[details.resolution as DiscrepancyResolution].toLowerCase()}. ${String(details.reason)}`
    case 'REALLOCATION_PROPOSED':
    case 'REALLOCATION_WITHDRAWN':
    case 'REALLOCATION_APPLIED':
    case 'REALLOCATION_DECLINED':
      return `${delivery}, new plan: ${(details.destinations as { shelterName: string; quantity: number }[])
        .map((part) => `${formatNumber(part.quantity)} to ${part.shelterName}`)
        .join(', ')}${details.declineReason ? `. ${String(details.declineReason)}` : ''}`
    case 'VOLUNTEER_APPLIED':
    case 'VOLUNTEER_REGISTERED':
      return `${String(details.volunteerName)}: ${VALUE_LABELS[String(details.vehicleType)]}, carries up to ${formatNumber(Number(details.carryingCapacity))} items`
    case 'VOLUNTEER_UPDATED':
      return `${String(details.volunteerName)}: ${describeChanges(details.changes)}`
  }
}
