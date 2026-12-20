import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Field } from '@/components/common/Field'
import { FormActions } from '@/components/common/FormActions'
import { FormDialog } from '@/components/common/FormDialog'
import { NativeSelect } from '@/components/common/NativeSelect'
import { SubmissionError } from '@/components/common/SubmissionError'
import { Versioned } from '@/components/common/Versioned'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { shelterApi } from '@/features/shelters/api'
import { isActive, URGENCY_LABELS } from '@/features/shelters/labels'
import { useCancelRequest, useReportLowerNeed, useUpdateRequest } from '@/features/shelters/queries'
import { useSubmission } from '@/hooks/useSubmission'
import { lowerNeedSchema } from '@/schemas/dispatch'
import { cancelRequestSchema, editRequestSchema } from '@/schemas/shelters'
import type { SupplyRequest } from '@/types/api'
import { formatNumber, toLocalInput } from '@/utils/format'

export type RequestDialog = 'edit' | 'cancel' | 'lower'

interface RequestDialogsProps {
  request: SupplyRequest | undefined
  /** The dialog to show, if any. */
  dialog: RequestDialog | null
  onClose: () => void
}

interface FormProps {
  request: SupplyRequest
  reload: () => void
  onDone: () => void
}

const settled = (request: SupplyRequest) => request.committedQuantity + request.fulfilledQuantity
const summary = (request: SupplyRequest) =>
  `${formatNumber(request.requestedQuantity)} ${ITEM_LABELS[request.itemType].toLowerCase()} for ${request.shelterName}`

/** An inactive shelter's requests can be cancelled, but not changed. */
export const canEdit = (request: SupplyRequest) => isActive(request) && request.shelterStatus === 'ACTIVE'
export const canCancel = (request: SupplyRequest) => request.status === 'OPEN' && settled(request) === 0
/** Once deliveries are on their way, needing fewer takes a decision about them. */
export const canReportLower = (request: SupplyRequest) => isActive(request) && request.committedQuantity > 0

export function RequestDialogs({ request, dialog, onClose }: RequestDialogsProps) {
  if (!request) return null
  const load = () => shelterApi.request(request.requestId)
  return (
    <>
      <FormDialog open={dialog === 'edit'} onClose={onClose} title="Edit request" description={`${summary(request)}. Earlier values stay in the history.`}>
        <Versioned record={request} load={load}>
          {(record, reload) => <EditForm request={record} reload={reload} onDone={onClose} />}
        </Versioned>
      </FormDialog>
      <FormDialog
        open={dialog === 'cancel'}
        onClose={onClose}
        title="Cancel request"
        description={`${summary(request)} will no longer count as demand. The request and its history are kept. This cannot be undone.`}
      >
        <Versioned record={request} load={load}>
          {(record, reload) => <CancelForm request={record} reload={reload} onDone={onClose} />}
        </Versioned>
      </FormDialog>
      <FormDialog
        open={dialog === 'lower'}
        onClose={onClose}
        title="Report a lower need"
        description={`${summary(request)}, of which ${formatNumber(request.committedQuantity)} are on their way. Enough deliveries are paused for an administrator to change, return or reallocate.`}
      >
        <Versioned record={request} load={load}>
          {(record, reload) => <LowerNeedForm request={record} reload={reload} onDone={onClose} />}
        </Versioned>
      </FormDialog>
    </>
  )
}

function EditForm({ request, reload, onDone }: FormProps) {
  const update = useUpdateRequest()
  const deadline = request.requiredBy ? toLocalInput(request.requiredBy) : ''
  const minimum = settled(request)
  const schema = useMemo(() => editRequestSchema(minimum, deadline), [minimum, deadline])
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      requestedQuantity: String(request.requestedQuantity),
      urgency: request.urgency,
      requiredBy: deadline,
      reason: request.reason,
      notes: request.notes ?? '',
    },
  })
  const submission = useSubmission(form, async ({ requiredBy, ...values }) => {
    const saved = await update.mutateAsync({
      id: request.requestId,
      body: {
        ...values,
        // Left out when untouched: the input has no seconds, so sending it back would alter the time.
        requiredBy: requiredBy === deadline ? undefined : requiredBy && new Date(requiredBy).toISOString(),
        version: request.version,
      },
    })
    toast.success('Request updated', { description: `${formatNumber(saved.openQuantity)} ${ITEM_LABELS[saved.itemType].toLowerCase()} outstanding` })
    onDone()
  })
  const { errors, isSubmitting } = form.formState
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Quantity"
          error={errors.requestedQuantity?.message}
          hint={minimum > 0 ? `${formatNumber(minimum)} already committed or fulfilled.` : 'The total needed, not the change.'}
        >
          {(control) => <Input {...control} {...form.register('requestedQuantity')} inputMode="numeric" autoComplete="off" />}
        </Field>
        <Field label="Urgency" error={errors.urgency?.message}>
          {(control) => (
            <NativeSelect {...control} {...form.register('urgency')}>
              {Object.entries(URGENCY_LABELS).map(([urgency, label]) => (
                <option key={urgency} value={urgency}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </div>
      <Field label="Required by" optional error={errors.requiredBy?.message}>
        {(control) => <Input {...control} {...form.register('requiredBy')} type="datetime-local" />}
      </Field>
      <Field label="Reason" error={errors.reason?.message}>
        {(control) => <Textarea {...control} {...form.register('reason')} rows={2} />}
      </Field>
      <Field label="Notes" optional error={errors.notes?.message}>
        {(control) => <Textarea {...control} {...form.register('notes')} rows={2} />}
      </Field>
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit="Save changes" submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}

function LowerNeedForm({ request, reload, onDone }: FormProps) {
  const report = useReportLowerNeed()
  const schema = useMemo(() => lowerNeedSchema(settled(request)), [request])
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { neededQuantity: '', reason: '' },
  })
  const submission = useSubmission(form, async (values, key) => {
    await report.mutateAsync({ id: request.requestId, body: { ...values, version: request.version }, key })
    toast.success('Lower need reported', { description: 'Deliveries on their way are now under review.' })
    onDone()
  })
  const { errors, isSubmitting } = form.formState
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      <Field label="Quantity still needed" hint="The total the shelter still needs, including what is on its way." error={errors.neededQuantity?.message}>
        {(control) => <Input {...control} {...form.register('neededQuantity')} inputMode="numeric" autoComplete="off" />}
      </Field>
      <Field label="Reason" error={errors.reason?.message}>
        {(control) => <Textarea {...control} {...form.register('reason')} rows={2} />}
      </Field>
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit="Report lower need" submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}

function CancelForm({ request, reload, onDone }: FormProps) {
  const cancel = useCancelRequest()
  const form = useForm<z.infer<typeof cancelRequestSchema>>({ resolver: zodResolver(cancelRequestSchema), defaultValues: { reason: '' } })
  const submission = useSubmission(form, async ({ reason }, key) => {
    await cancel.mutateAsync({ id: request.requestId, body: { reason, version: request.version }, key })
    toast.success('Request cancelled', { description: summary(request) })
    onDone()
  })
  const { errors, isSubmitting } = form.formState
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      <Field label="Reason for cancelling" optional error={errors.reason?.message}>
        {(control) => <Textarea {...control} {...form.register('reason')} rows={2} />}
      </Field>
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit="Cancel request" cancel="Keep request" submitting={isSubmitting} onCancel={onDone} destructive />
    </form>
  )
}
