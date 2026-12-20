import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Detail, DetailList } from '@/components/common/Detail'
import { Field } from '@/components/common/Field'
import { FormActions } from '@/components/common/FormActions'
import { FormDialog } from '@/components/common/FormDialog'
import { NativeSelect } from '@/components/common/NativeSelect'
import { SubmissionError } from '@/components/common/SubmissionError'
import { Versioned } from '@/components/common/Versioned'
import { Textarea } from '@/components/ui/textarea'
import { verificationApi } from '@/features/verification/api'
import { CUSTODY_LABELS, REASON_LABELS, RESOLUTION_LABELS } from '@/features/verification/labels'
import { useResolveDiscrepancy } from '@/features/verification/queries'
import { useSubmission } from '@/hooks/useSubmission'
import { resolutionSchema } from '@/schemas/verification'
import type { Discrepancy } from '@/types/api'
import { formatDateTime, formatNumber, formatSigned } from '@/utils/format'

/** The report, and what can be done about it. Neither choice completes the delivery: the shelter does. */
export function DiscrepancyDialog({ discrepancy, onClose }: { discrepancy: Discrepancy | undefined; onClose: () => void }) {
  if (!discrepancy) return null
  return (
    <FormDialog
      open
      onClose={onClose}
      title="Delivery discrepancy"
      description={`${discrepancy.shelterName} counted ${formatNumber(discrepancy.reportedQuantity)} instead of ${formatNumber(discrepancy.expectedQuantity)}.`}
    >
      <Versioned record={discrepancy} load={() => verificationApi.discrepancy(discrepancy.discrepancyId)}>
        {(record, reload) => (
          <>
            <Report discrepancy={record} />
            {record.status === 'OPEN' && <ResolveForm discrepancy={record} reload={reload} onDone={onClose} />}
          </>
        )}
      </Versioned>
    </FormDialog>
  )
}

function Report({ discrepancy: d }: { discrepancy: Discrepancy }) {
  return (
    <DetailList>
      <Detail term="Reason">{REASON_LABELS[d.reason]}</Detail>
      <Detail term="Difference">{formatSigned(d.difference)}</Detail>
      <Detail term="Supplies now">{CUSTODY_LABELS[d.custody]}</Detail>
      {d.condition && <Detail term="Condition">{d.condition}</Detail>}
      {d.notes && <Detail term="Notes">{d.notes}</Detail>}
      <Detail term="From">{d.centreName}</Detail>
      <Detail term="Volunteer">{d.volunteerName}</Detail>
      <Detail term="Reported">
        {formatDateTime(d.createdAt)} by {d.reportedByName}
      </Detail>
      <Detail term="Delivery">
        <Link to={`/admin/dispatch/orders/${d.deliveryId}`} className="font-mono text-xs underline underline-offset-2 hover:text-primary">
          {d.deliveryId}
        </Link>
      </Detail>
      {d.resolution && d.resolvedAt && (
        <Detail term="Decision">
          {RESOLUTION_LABELS[d.resolution]}: {d.resolutionDetails}
          <span className="block text-xs text-muted-foreground">
            {formatDateTime(d.resolvedAt)} by {d.resolvedByName}
          </span>
        </Detail>
      )}
    </DetailList>
  )
}

function ResolveForm({ discrepancy: d, reload, onDone }: { discrepancy: Discrepancy; reload: () => void; onDone: () => void }) {
  const resolve = useResolveDiscrepancy()
  const missing = -d.difference
  const correctable = missing > 0 && d.reportedQuantity > 0
  const form = useForm<z.infer<typeof resolutionSchema>>({
    resolver: zodResolver(resolutionSchema),
    defaultValues: { resolution: '' as 'RECOUNT', details: '' },
  })
  const submission = useSubmission(form, async (values) => {
    await resolve.mutateAsync({ id: d.discrepancyId, body: { ...values, version: d.version } })
    toast.success('Discrepancy resolved', { description: 'The shelter can now verify the delivery with a new code.' })
    onDone()
  })
  const { errors, isSubmitting } = form.formState
  const corrected = form.watch('resolution') === 'QUANTITY_CORRECTED'
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4 border-t pt-4">
      <Field
        label="What happens next"
        error={errors.resolution?.message}
        hint={
          corrected
            ? `The delivery is lowered to ${formatNumber(d.reportedQuantity)}. The ${formatNumber(missing)} missing items leave the stock as an adjustment, and the shelter's demand for them is outstanding again.`
            : 'Either way, the shelter still has to confirm receipt with a new code.'
        }
      >
        {(control) => (
          <NativeSelect {...control} {...form.register('resolution')}>
            <option value="">Choose</option>
            <option value="RECOUNT">Ask the shelter to count again</option>
            {correctable && <option value="QUANTITY_CORRECTED">Accept the count and write off {formatNumber(missing)}</option>}
          </NativeSelect>
        )}
      </Field>
      <Field label="Explanation" error={errors.details?.message}>
        {(control) => <Textarea {...control} {...form.register('details')} rows={2} />}
      </Field>
      <p className="text-xs text-muted-foreground">
        To take the supplies back or send them to another shelter,{' '}
        <Link to={`/admin/dispatch/orders/${d.deliveryId}`} className="text-foreground underline underline-offset-2 hover:text-primary">
          open the delivery
        </Link>{' '}
        and choose Confirm return or Reallocate. That settles this report too.
      </p>
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit="Resolve" submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}
