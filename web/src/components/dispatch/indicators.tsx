import { StatusIndicator, type Tone } from '@/components/common/StatusIndicator'
import { APPROVAL_LABELS, AVAILABILITY_LABELS, DELIVERY_STATUS_LABELS, PLAN_STATUS_LABELS } from '@/features/dispatch/labels'
import type { DeliveryStatus, ReallocationStatus, Volunteer } from '@/types/api'

const DELIVERY_TONE: Record<DeliveryStatus, Tone> = {
  PENDING: 'warning',
  CLAIMED: 'warning',
  IN_TRANSIT: 'good',
  AWAITING_VERIFICATION: 'good',
  REQUIRES_REVIEW: 'critical',
  DELIVERED: 'good',
  CANCELLED: 'neutral',
  SUPERSEDED: 'neutral',
}
const PLAN_TONE: Record<ReallocationStatus, Tone> = { PROPOSED: 'warning', APPLIED: 'good', DECLINED: 'critical', WITHDRAWN: 'neutral' }
const APPROVAL_TONE = { PENDING: 'warning', APPROVED: 'good', INACTIVE: 'neutral' } as const

export const DeliveryStatusIndicator = ({ status }: { status: DeliveryStatus }) => (
  <StatusIndicator tone={DELIVERY_TONE[status]} label={DELIVERY_STATUS_LABELS[status]} />
)
export const PlanStatusIndicator = ({ status }: { status: ReallocationStatus }) => (
  <StatusIndicator tone={PLAN_TONE[status]} label={PLAN_STATUS_LABELS[status]} />
)
export const ApprovalIndicator = ({ status }: { status: Volunteer['approvalStatus'] }) => (
  <StatusIndicator tone={APPROVAL_TONE[status]} label={APPROVAL_LABELS[status]} />
)

/** Whether the volunteer could take an order now. */
export function AvailabilityIndicator({ volunteer }: { volunteer: Volunteer }) {
  if (volunteer.activeDeliveryIds.length > 0) return <StatusIndicator tone="warning" label="On a delivery" />
  return <StatusIndicator tone={volunteer.availability === 'AVAILABLE' ? 'good' : 'neutral'} label={AVAILABILITY_LABELS[volunteer.availability]} />
}
