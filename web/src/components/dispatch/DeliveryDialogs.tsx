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
import { dispatchApi, type StepName } from '@/features/dispatch/api'
import { supplies, type DeliveryAction } from '@/features/dispatch/labels'
import { useDeliveryStep, useUpdateDelivery } from '@/features/dispatch/queries'
import { URGENCY_LABELS } from '@/features/shelters/labels'
import { useSubmission } from '@/hooks/useSubmission'
import { editOrderSchema, pickupSchema, reasonSchema, returnSchema } from '@/schemas/dispatch'
import type { Delivery } from '@/types/api'
import { formatNumber, toLocalInput } from '@/utils/format'
import { ReallocationForm } from './ReallocationForm'

export interface DeliveryFormProps {
  delivery: Delivery
  reload: () => void
  onDone: () => void
}

interface DeliveryDialogsProps {
  delivery: Delivery | undefined
  /** The dialog to show, if any. */
  action: DeliveryAction | null
  onClose: () => void
}

const TITLES: Record<DeliveryAction, string> = {
  pickup: 'Confirm pickup',
  reallocate: 'Reallocate delivery',
  resume: 'Resume delivery',
  return: 'Confirm return',
  edit: 'Edit delivery order',
  problem: 'Report a problem',
  cancel: 'Cancel delivery',
}

function describe(delivery: Delivery, action: DeliveryAction): string {
  const order = `${supplies(delivery)} from ${delivery.centre.name} to ${delivery.shelter.name}`
  const volunteer = delivery.volunteer?.name ?? 'the volunteer'
  switch (action) {
    case 'pickup':
      return `${order}. Confirm only once ${volunteer} has the supplies. The reserved stock then counts as in transit.`
    case 'reallocate':
      return `${order}. Nothing changes until ${volunteer} accepts the plan. The supplies stay in transit.`
    case 'resume':
      return `${order}. The review ends and the delivery carries on as it was.`
    case 'return':
      return `${order}. Confirm only what is physically back at ${delivery.centre.name}. The delivery ends, and the shelter's demand is outstanding again.`
    case 'edit':
      return `${order}. Earlier values stay in the history.`
    case 'problem':
      return `${order}. The delivery is paused until you decide what happens to it.`
    case 'cancel':
      return delivery.status === 'PENDING'
        ? `${order}. No stock was reserved, so none is released. This cannot be undone.`
        : `${order}. The reserved stock becomes available and the demand outstanding again, and ${volunteer} is free for other deliveries. This cannot be undone.`
  }
}

export function DeliveryDialogs({ delivery, action, onClose }: DeliveryDialogsProps) {
  if (!delivery || !action) return null
  return (
    <FormDialog open onClose={onClose} title={TITLES[action]} description={describe(delivery, action)}>
      <Versioned record={delivery} load={() => dispatchApi.delivery(delivery.deliveryId)}>
        {(record, reload) => <ActionForm action={action} delivery={record} reload={reload} onDone={onClose} />}
      </Versioned>
    </FormDialog>
  )
}

function ActionForm({ action, ...props }: DeliveryFormProps & { action: DeliveryAction }) {
  switch (action) {
    case 'pickup':
      return <PickupForm {...props} />
    case 'reallocate':
      return <ReallocationForm {...props} />
    case 'return':
      return <ReturnForm {...props} />
    case 'edit':
      return <EditForm {...props} />
    case 'resume':
      return <ReasonForm {...props} step="resolve" label="What was decided" submit="Resume delivery" done="Delivery resumed" />
    case 'problem':
      return <ReasonForm {...props} step="report-disruption" label="What happened" submit="Pause delivery" done="Delivery paused for review" />
    case 'cancel':
      return <ReasonForm {...props} step="cancel" label="Reason for cancelling" submit="Cancel delivery" cancel="Keep delivery" done="Delivery cancelled" destructive />
  }
}

interface ReasonFormProps extends DeliveryFormProps {
  step: StepName
  label: string
  submit: string
  cancel?: string
  done: string
  destructive?: boolean
}

function ReasonForm({ delivery, reload, onDone, step, label, submit, cancel, done, destructive }: ReasonFormProps) {
  const take = useDeliveryStep()
  const form = useForm<z.infer<typeof reasonSchema>>({ resolver: zodResolver(reasonSchema), defaultValues: { reason: '' } })
  const submission = useSubmission(form, async ({ reason }, key) => {
    await take.mutateAsync({ id: delivery.deliveryId, step, body: { reason, version: delivery.version }, key })
    toast.success(done, { description: supplies(delivery) })
    onDone()
  })
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      <Field label={label} error={form.formState.errors.reason?.message}>
        {(control) => <Textarea {...control} {...form.register('reason')} rows={3} />}
      </Field>
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit={submit} cancel={cancel} submitting={form.formState.isSubmitting} onCancel={onDone} destructive={destructive} />
    </form>
  )
}

function PickupForm({ delivery, reload, onDone }: DeliveryFormProps) {
  const take = useDeliveryStep()
  const form = useForm<z.input<typeof pickupSchema>, unknown, z.output<typeof pickupSchema>>({
    resolver: zodResolver(pickupSchema),
    defaultValues: { quantityCollected: '' },
  })
  const submission = useSubmission(form, async ({ quantityCollected }, key) => {
    const saved = await take.mutateAsync({
      id: delivery.deliveryId,
      step: 'confirm-pickup',
      body: { quantityCollected, version: delivery.version },
      key,
    })
    if (saved.status === 'IN_TRANSIT') toast.success('Pickup confirmed', { description: `${supplies(saved)} in transit` })
    else toast.warning('The count does not match the order', { description: 'No stock was moved. The delivery needs review.' })
    onDone()
  })
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      <Field
        label="Quantity counted"
        hint={`The order is for ${formatNumber(delivery.quantity)}. A different count moves no stock and opens a review.`}
        error={form.formState.errors.quantityCollected?.message}
      >
        {(control) => <Input {...control} {...form.register('quantityCollected')} inputMode="numeric" autoComplete="off" />}
      </Field>
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit="Confirm pickup" submitting={form.formState.isSubmitting} onCancel={onDone} />
    </form>
  )
}

function ReturnForm({ delivery, reload, onDone }: DeliveryFormProps) {
  const take = useDeliveryStep()
  const schema = useMemo(() => returnSchema(delivery.quantity), [delivery.quantity])
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { quantityReturned: '', reason: '' },
  })
  const submission = useSubmission(form, async (values, key) => {
    await take.mutateAsync({ id: delivery.deliveryId, step: 'confirm-return', body: { ...values, version: delivery.version }, key })
    toast.success('Return confirmed', { description: `${formatNumber(values.quantityReturned)} available again at ${delivery.centre.name}` })
    onDone()
  })
  const { errors, isSubmitting } = form.formState
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      <Field
        label="Quantity returned"
        hint={`${formatNumber(delivery.quantity)} were collected. Missing items are recorded as a stock adjustment.`}
        error={errors.quantityReturned?.message}
      >
        {(control) => <Input {...control} {...form.register('quantityReturned')} inputMode="numeric" autoComplete="off" />}
      </Field>
      <Field label="Reason" error={errors.reason?.message}>
        {(control) => <Textarea {...control} {...form.register('reason')} rows={2} />}
      </Field>
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit="Confirm return" submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}

function EditForm({ delivery, reload, onDone }: DeliveryFormProps) {
  const update = useUpdateDelivery()
  const deadline = delivery.requiredBy ? toLocalInput(delivery.requiredBy) : ''
  const accepted = delivery.status === 'PENDING' ? null : delivery.quantity
  const schema = useMemo(() => editOrderSchema(deadline, accepted), [deadline, accepted])
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      quantity: String(delivery.quantity),
      requiredCapacity: String(delivery.requiredCapacity),
      priority: delivery.priority,
      requiredBy: deadline,
      pickupInstructions: delivery.pickupInstructions ?? '',
      deliveryInstructions: delivery.deliveryInstructions ?? '',
      notes: delivery.notes ?? '',
    },
  })
  const submission = useSubmission(form, async ({ requiredBy, requiredCapacity, ...values }) => {
    const saved = await update.mutateAsync({
      id: delivery.deliveryId,
      body: {
        ...values,
        // Left out when untouched, so that it follows the quantity, and so that the deadline keeps its seconds.
        requiredCapacity: requiredCapacity === delivery.requiredCapacity ? undefined : requiredCapacity,
        requiredBy: requiredBy === deadline ? undefined : requiredBy && new Date(requiredBy).toISOString(),
        version: delivery.version,
      },
    })
    toast.success('Delivery order updated', { description: supplies(saved) })
    onDone()
  })
  const { errors, isSubmitting } = form.formState
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Quantity" hint={accepted === null ? undefined : 'Can only be lowered. The difference is released.'} error={errors.quantity?.message}>
          {(control) => <Input {...control} {...form.register('quantity')} inputMode="numeric" autoComplete="off" />}
        </Field>
        <Field label="Carrying capacity needed" hint="Number of items" error={errors.requiredCapacity?.message}>
          {(control) => <Input {...control} {...form.register('requiredCapacity')} inputMode="numeric" autoComplete="off" />}
        </Field>
        <Field label="Priority" error={errors.priority?.message}>
          {(control) => (
            <NativeSelect {...control} {...form.register('priority')}>
              {Object.entries(URGENCY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Deliver by" optional error={errors.requiredBy?.message}>
          {(control) => <Input {...control} {...form.register('requiredBy')} type="datetime-local" />}
        </Field>
      </div>
      <Field label="Pickup instructions" optional error={errors.pickupInstructions?.message}>
        {(control) => <Textarea {...control} {...form.register('pickupInstructions')} rows={2} />}
      </Field>
      <Field label="Delivery instructions" optional error={errors.deliveryInstructions?.message}>
        {(control) => <Textarea {...control} {...form.register('deliveryInstructions')} rows={2} />}
      </Field>
      <Field label="Internal notes" optional hint="Volunteers cannot see these." error={errors.notes?.message}>
        {(control) => <Textarea {...control} {...form.register('notes')} rows={2} />}
      </Field>
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit="Save changes" submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}
