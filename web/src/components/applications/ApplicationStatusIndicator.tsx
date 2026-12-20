import { StatusIndicator } from '@/components/common/StatusIndicator'
import { APPLICATION_STATUS_LABELS } from '@/features/applications/labels'
import type { ApplicationStatus } from '@/types/api'

const TONE = { PENDING: 'warning', APPROVED: 'good', REJECTED: 'neutral' } as const

export const ApplicationStatusIndicator = ({ status }: { status: ApplicationStatus }) => (
  <StatusIndicator tone={TONE[status]} label={APPLICATION_STATUS_LABELS[status]} />
)
