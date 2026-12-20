import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { FormActions } from '@/components/common/FormActions'
import { FormDialog } from '@/components/common/FormDialog'
import { EmptyState } from '@/components/common/States'
import { SubmissionError } from '@/components/common/SubmissionError'
import { Button } from '@/components/ui/button'
import { supplies } from '@/features/dispatch/labels'
import { useWithdrawPlan } from '@/features/dispatch/queries'
import { useSubmission } from '@/hooks/useSubmission'
import type { ReallocationPlan } from '@/types/api'
import { formatDateTime, formatNumber } from '@/utils/format'
import { PlanStatusIndicator } from './indicators'

const deliveryLink = (id: string, text: string) => (
  <Link to={`/admin/dispatch/orders/${id}`} className="underline underline-offset-2 hover:text-primary">
    {text}
  </Link>
)

export function PlanList({ plans, empty }: { plans: ReallocationPlan[]; empty: string }) {
  const [withdrawing, setWithdrawing] = useState<ReallocationPlan | null>(null)
  if (plans.length === 0) return <EmptyState title={empty} />
  return (
    <>
      <ul className="divide-y">
        {plans.map((plan) => (
          <li key={plan.planId} className="grid gap-2 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p className="font-medium">
                {supplies(plan)} meant for {plan.original.shelterName}
              </p>
              <span className="flex items-center gap-3">
                <PlanStatusIndicator status={plan.status} />
                {plan.status === 'PROPOSED' && (
                  <Button variant="outline" size="xs" onClick={() => setWithdrawing(plan)} aria-label={`Withdraw plan for ${supplies(plan)}`}>
                    Withdraw
                  </Button>
                )}
              </span>
            </div>
            <ul className="grid gap-0.5">
              {plan.destinations.map((part) => (
                <li key={part.requestId}>
                  <span className="tabular-nums">{formatNumber(part.quantity)}</span> to {part.shelterName}
                  {part.requestId === plan.original.requestId && <span className="text-muted-foreground"> (as before)</span>}
                  {part.deliveryId && <> ({deliveryLink(part.deliveryId, 'new delivery')})</>}
                </li>
              ))}
            </ul>
            <p className="text-xs break-words text-muted-foreground">
              {plan.declineReason && <span className="block text-foreground">Declined: {plan.declineReason}</span>}
              {plan.reason}. Proposed {formatDateTime(plan.createdAt)} by {plan.proposedByName}. {deliveryLink(plan.deliveryId, 'Original delivery')}
            </p>
          </li>
        ))}
      </ul>
      {withdrawing && (
        <FormDialog
          open
          onClose={() => setWithdrawing(null)}
          title="Withdraw plan"
          description="The volunteer can no longer accept it. The delivery stays under review until you decide again."
        >
          <WithdrawForm plan={withdrawing} onDone={() => setWithdrawing(null)} />
        </FormDialog>
      )}
    </>
  )
}

function WithdrawForm({ plan, onDone }: { plan: ReallocationPlan; onDone: () => void }) {
  const withdraw = useWithdrawPlan()
  const form = useForm()
  const submission = useSubmission(form, async (_, key) => {
    await withdraw.mutateAsync({ id: plan.planId, version: plan.version, key })
    toast.success('Plan withdrawn')
    onDone()
  })
  return (
    <form onSubmit={(event) => void submission.submit(event)} className="grid gap-4">
      <SubmissionError {...submission} reload={onDone} />
      <FormActions submit="Withdraw plan" cancel="Keep plan" submitting={form.formState.isSubmitting} onCancel={onDone} destructive />
    </form>
  )
}
