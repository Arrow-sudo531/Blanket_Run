import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { Field, FormError } from '@/components/common/Field'
import { NativeSelect } from '@/components/common/NativeSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { CUSTODY_LABELS, REASON_LABELS } from '@/features/verification/labels'
import { useConfirmReceipt, useReportDiscrepancy } from '@/features/verification/queries'
import { useSubmission } from '@/hooks/useSubmission'
import { discrepancySchema, receiptSchema } from '@/schemas/verification'
import type { DeliveryReceipt, Discrepancy, VerifiableDelivery } from '@/types/api'
import { formatNumber } from '@/utils/format'

interface FormProps<T> {
  code: string
  delivery: VerifiableDelivery
  onDone: (result: T) => void
  /** Leaves this form: to the other one, or to the scanner. */
  onOther: () => void
}

/** Nothing counts as delivered before the server has answered. Sending again after a lost answer is safe. */
export function ConfirmReceiptForm({ code, delivery, onDone, onOther }: FormProps<DeliveryReceipt>) {
  const confirm = useConfirmReceipt()
  const schema = useMemo(() => receiptSchema(delivery.expectedQuantity), [delivery.expectedQuantity])
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { receivedQuantity: '', counted: false },
  })
  const { submit, error } = useSubmission(form, async ({ receivedQuantity }, key) =>
    onDone(
      await confirm.mutateAsync({
        body: { verificationCode: code, receivedQuantity, expectedDeliveryVersion: delivery.version },
        key,
      }),
    ),
  )
  const { errors, isSubmitting } = form.formState
  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-4">
      <Field label="Usable quantity received" hint={`Expected: ${formatNumber(delivery.expectedQuantity)}`} error={errors.receivedQuantity?.message}>
        {(control) => <Input {...control} {...form.register('receivedQuantity')} inputMode="numeric" autoComplete="off" />}
      </Field>
      <div className="grid gap-1">
        <label className="flex items-start gap-2">
          <input type="checkbox" {...form.register('counted')} aria-invalid={Boolean(errors.counted)} className="mt-0.5 size-4 shrink-0 accent-primary" />
          I confirm that these supplies have been physically received and counted.
        </label>
        {errors.counted && <p className="text-xs text-destructive">{errors.counted.message}</p>}
      </div>
      <FormError message={error} />
      <Actions submit="Confirm delivery" submitting={isSubmitting} other="Report quantity discrepancy" onOther={onOther} />
    </form>
  )
}

export function DiscrepancyForm({ code, delivery, onDone, onOther }: FormProps<Discrepancy>) {
  const report = useReportDiscrepancy()
  const schema = useMemo(() => discrepancySchema(delivery.expectedQuantity), [delivery.expectedQuantity])
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reportedQuantity: '', reason: '' as 'MISSING', custody: '' as 'AT_SHELTER', condition: '', notes: '' },
  })
  const { submit, error } = useSubmission(form, async ({ condition, notes, ...values }, key) =>
    onDone(
      await report.mutateAsync({
        body: {
          ...values,
          condition: condition || null,
          notes: notes || null,
          verificationCode: code,
          expectedDeliveryVersion: delivery.version,
        },
        key,
      }),
    ),
  )
  const { errors, isSubmitting } = form.formState
  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-4">
      <p className="text-muted-foreground">
        An administrator decides what happens next. Until then the delivery is paused and nothing is recorded as received.
      </p>
      <Field label="Usable quantity counted" hint={`Expected: ${formatNumber(delivery.expectedQuantity)}`} error={errors.reportedQuantity?.message}>
        {(control) => <Input {...control} {...form.register('reportedQuantity')} inputMode="numeric" autoComplete="off" />}
      </Field>
      <Field label="Reason" error={errors.reason?.message}>
        {(control) => (
          <NativeSelect {...control} {...form.register('reason')}>
            <Options labels={REASON_LABELS} />
          </NativeSelect>
        )}
      </Field>
      <Field label="Where the supplies are now" error={errors.custody?.message}>
        {(control) => (
          <NativeSelect {...control} {...form.register('custody')}>
            <Options labels={CUSTODY_LABELS} />
          </NativeSelect>
        )}
      </Field>
      <Field label="Condition of the supplies" optional error={errors.condition?.message}>
        {(control) => <Textarea {...control} {...form.register('condition')} rows={2} />}
      </Field>
      <Field label="Notes" optional error={errors.notes?.message}>
        {(control) => <Textarea {...control} {...form.register('notes')} rows={2} />}
      </Field>
      <FormError message={error} />
      <Actions submit="Send report" submitting={isSubmitting} other="Back" onOther={onOther} />
    </form>
  )
}

const Options = ({ labels }: { labels: Record<string, string> }): ReactNode => (
  <>
    <option value="">Choose</option>
    {Object.entries(labels).map(([value, label]) => (
      <option key={value} value={value}>
        {label}
      </option>
    ))}
  </>
)

function Actions({ submit, submitting, other, onOther }: { submit: string; submitting: boolean; other: string; onOther: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={submitting}>
        {submitting && <Loader2 className="animate-spin" />}
        {submit}
      </Button>
      <Button type="button" variant="outline" onClick={onOther} disabled={submitting}>
        {other}
      </Button>
    </div>
  )
}
