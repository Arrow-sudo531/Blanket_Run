import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, X } from 'lucide-react'
import { useMemo } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Field, FormError } from '@/components/common/Field'
import { FormActions } from '@/components/common/FormActions'
import { NativeSelect } from '@/components/common/NativeSelect'
import { SubmissionError } from '@/components/common/SubmissionError'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { supplies } from '@/features/dispatch/labels'
import { useProposeReallocation } from '@/features/dispatch/queries'
import { byPriority, isActive, URGENCY_LABELS } from '@/features/shelters/labels'
import { useRequests } from '@/features/shelters/queries'
import { useSubmission } from '@/hooks/useSubmission'
import { reallocationSchema } from '@/schemas/dispatch'
import { formatNumber } from '@/utils/format'
import type { DeliveryFormProps } from './DeliveryDialogs'

const MAX_DESTINATIONS = 5

/** The administrator chooses; nothing is suggested or ranked beyond the requests' own urgency. */
export function ReallocationForm({ delivery, reload, onDone }: DeliveryFormProps) {
  const propose = useProposeReallocation()
  const requests = useRequests()
  const schema = useMemo(() => reallocationSchema(delivery.quantity), [delivery.quantity])
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { destinations: [{ requestId: '', quantity: String(delivery.quantity) }], reason: '' },
  })
  const rows = useFieldArray({ control: form.control, name: 'destinations' })
  const submission = useSubmission(form, async (values, key) => {
    await propose.mutateAsync({ body: { ...values, deliveryId: delivery.deliveryId, version: delivery.version }, key })
    toast.success('Plan proposed', { description: `${supplies(delivery)} wait for the volunteer to accept` })
    onDone()
  })
  const current = (requestId: string) => requestId === delivery.requestId
  const options = (requests.data?.items ?? [])
    .filter(
      (r) => r.itemType === delivery.itemType && isActive(r) && r.shelterStatus === 'ACTIVE' && (current(r.requestId) || r.openQuantity > 0),
    )
    .sort(byPriority)
  const { errors, isSubmitting } = form.formState

  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      {requests.data && !options.some((r) => !current(r.requestId)) && (
        <p className="rounded-md border bg-slate-50 px-3 py-2">No other shelter has an open request for this item.</p>
      )}
      <fieldset className="grid gap-3">
        <legend className="mb-2 font-medium">Where the {formatNumber(delivery.quantity)} items go</legend>
        {rows.fields.map((row, index) => (
          <div key={row.id} className="grid grid-cols-[1fr_5rem_2.25rem] gap-3">
            <Field label="Destination" error={errors.destinations?.[index]?.requestId?.message}>
              {(control) => (
                <NativeSelect {...control} {...form.register(`destinations.${index}.requestId`)}>
                  <option value="">Choose a request</option>
                  {options.map((r) => (
                    <option key={r.requestId} value={r.requestId}>
                      {r.shelterName} ({current(r.requestId) ? 'current' : `${formatNumber(r.openQuantity)} outstanding, ${URGENCY_LABELS[r.urgency].toLowerCase()}`})
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field label="Quantity" error={errors.destinations?.[index]?.quantity?.message}>
              {(control) => <Input {...control} {...form.register(`destinations.${index}.quantity`)} inputMode="numeric" autoComplete="off" />}
            </Field>
            {rows.fields.length > 1 && (
              <Button type="button" variant="ghost" size="icon" className="mt-5" onClick={() => rows.remove(index)} aria-label={`Remove destination ${index + 1}`}>
                <X />
              </Button>
            )}
          </div>
        ))}
        {rows.fields.length < MAX_DESTINATIONS && (
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => rows.append({ requestId: '', quantity: '' })}>
            <Plus />
            Split between destinations
          </Button>
        )}
      </fieldset>
      <FormError message={errors.destinations?.root?.message ?? errors.destinations?.message ?? null} />
      <Field label="Reason" error={errors.reason?.message}>
        {(control) => <Textarea {...control} {...form.register('reason')} rows={2} />}
      </Field>
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit="Propose plan" submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}
