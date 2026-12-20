import { zodResolver } from '@hookform/resolvers/zod'
import { cn } from 'cn'
import { useState, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Detail, DetailList } from '@/components/common/Detail'
import { Field, FormError } from '@/components/common/Field'
import { FormActions } from '@/components/common/FormActions'
import { NativeSelect } from '@/components/common/NativeSelect'
import { Panel } from '@/components/common/Panel'
import { Urgency } from '@/components/shelters/indicators'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useCreateDelivery } from '@/features/dispatch/queries'
import { supplies } from '@/features/dispatch/labels'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { byPriority, URGENCY_LABELS } from '@/features/shelters/labels'
import { useSubmission } from '@/hooks/useSubmission'
import { orderSchema } from '@/schemas/dispatch'
import type { Centre, InventoryItem, Shelter, SupplyRequest } from '@/types/api'
import { formatDateTime, formatNumber, toLocalInput } from '@/utils/format'

interface OrderFormProps {
  /** Active centres only. */
  centres: Centre[]
  stock: InventoryItem[]
  /** Active shelters only. */
  shelters: Shelter[]
  /** Requests with outstanding demand from those shelters. */
  requests: SupplyRequest[]
  requestId?: string
}

type Schema = ReturnType<typeof orderSchema>
const ORDERS = '/admin/dispatch/orders'

const addressOf = (s: Shelter) => `${s.address}, ${s.city}, ${s.state} ${s.postalCode}`
/** A deadline that has passed would only be refused again. */
const deadlineOf = (request?: SupplyRequest) =>
  request?.requiredBy && new Date(request.requiredBy) > new Date() ? toLocalInput(request.requiredBy) : ''

export function OrderForm({ centres, stock, shelters, requests, requestId }: OrderFormProps) {
  const create = useCreateDelivery()
  const navigate = useNavigate()
  const [reviewing, setReviewing] = useState(false)
  const preset = requests.find((r) => r.requestId === requestId)
  const availableAt = (centreId: string, itemType?: string) =>
    stock.find((item) => item.centreId === centreId && item.itemType === itemType)?.available ?? 0

  const form = useForm<z.input<Schema>, unknown, z.output<Schema>>({
    // Built for every validation, from the stock and demand as they were last loaded.
    resolver: (values, context, options) => {
      const chosen = requests.find((r) => r.requestId === values.requestId)
      const limits = chosen ? { outstanding: chosen.openQuantity, available: availableAt(values.centreId, chosen.itemType) } : {}
      return zodResolver(orderSchema(limits))(values, context, options)
    },
    defaultValues: {
      centreId: centres.length === 1 ? centres[0].centreId : '',
      shelterId: preset?.shelterId ?? '',
      requestId: preset?.requestId ?? '',
      quantity: '',
      requiredCapacity: '',
      priority: preset?.urgency ?? 'NORMAL',
      requiredBy: deadlineOf(preset),
      pickupInstructions: '',
      deliveryInstructions: '',
      notes: '',
    },
  })
  const { errors, isSubmitting } = form.formState
  const values = useWatch({ control: form.control }) as z.input<Schema>
  const centre = centres.find(({ centreId }) => centreId === values.centreId)
  const shelter = shelters.find(({ shelterId }) => shelterId === values.shelterId)
  const request = requests.find((r) => r.requestId === values.requestId)
  const available = centre && request ? availableAt(centre.centreId, request.itemType) : undefined

  const { submit, error } = useSubmission(form, async (order, key) => {
    const saved = await create.mutateAsync({
      key,
      body: {
        centreId: order.centreId,
        requestId: order.requestId,
        quantity: order.quantity,
        requiredCapacity: order.requiredCapacity ?? undefined,
        priority: order.priority,
        requiredBy: order.requiredBy ? new Date(order.requiredBy).toISOString() : null,
        pickupInstructions: order.pickupInstructions,
        deliveryInstructions: order.deliveryInstructions,
        notes: order.notes,
      },
    })
    toast.success('Delivery order published', { description: `${supplies(saved)} to ${saved.shelter.name}` })
    void navigate(`${ORDERS}/${saved.deliveryId}`)
  })

  const chooseRequest = (next?: SupplyRequest) => {
    form.setValue('requestId', next?.requestId ?? '', { shouldValidate: form.formState.isSubmitted })
    form.setValue('priority', next?.urgency ?? 'NORMAL')
    form.setValue('requiredBy', deadlineOf(next))
  }

  // A refusal of one field brings the form back, because that is where its message is shown.
  if (reviewing && centre && shelter && request && Object.keys(errors).length === 0) {
    return (
      <Panel title="Review the order" className="max-w-3xl">
        <form onSubmit={(event) => void submit(event)} className="grid gap-5 p-4">
          <DetailList>
            <Detail term="Supplies">
              <span className="font-semibold">{supplies({ quantity: Number(values.quantity), itemType: request.itemType })}</span>
            </Detail>
            <Detail term="Priority">
              <Urgency urgency={values.priority} />
            </Detail>
            <Detail term="Pickup">
              {centre.name}
              <span className="block text-muted-foreground">{centre.address}</span>
            </Detail>
            <Detail term="Destination">
              {shelter.name}
              <span className="block text-muted-foreground">{addressOf(shelter)}</span>
            </Detail>
            <Detail term="Deliver by">{values.requiredBy ? formatDateTime(values.requiredBy) : 'Not set'}</Detail>
            <Detail term="Capacity needed">{values.requiredCapacity || values.quantity} items</Detail>
            <Detail term="Pickup instructions">{values.pickupInstructions || 'None'}</Detail>
            <Detail term="Delivery instructions">{values.deliveryInstructions || 'None'}</Detail>
            <Detail term="Internal notes">{values.notes || 'None'}</Detail>
          </DetailList>
          <p className="rounded-md border bg-slate-50 px-3 py-2">
            Publishing offers this delivery to volunteers and reserves nothing. Stock and demand are checked again when a volunteer claims it, and only then
            reserved.
          </p>
          <FormError message={error} />
          <FormActions submit="Publish order" cancel="Back" submitting={isSubmitting} onCancel={() => setReviewing(false)} />
        </form>
      </Panel>
    )
  }

  return (
    <form onSubmit={(event) => void form.handleSubmit(() => setReviewing(true))(event)} noValidate className="grid max-w-3xl gap-4">
      <Step number={1} title="Collection centre">
        <Field label="Pick up from" error={errors.centreId?.message}>
          {(control) => (
            <NativeSelect {...control} {...form.register('centreId')}>
              <option value="">Choose a collection centre</option>
              {centres.map((c) => (
                <option key={c.centreId} value={c.centreId}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        {centre && (
          <DetailList>
            <Detail term="Address">{centre.address}</Detail>
            <Detail term="Available">
              {stock
                .filter((item) => item.centreId === centre.centreId && item.available > 0)
                .map((item) => `${formatNumber(item.available)} ${ITEM_LABELS[item.itemType].toLowerCase()}`)
                .join(', ') || 'Nothing in stock'}
            </Detail>
          </DetailList>
        )}
      </Step>

      <Step number={2} title="Shelter">
        <Field label="Deliver to" hint="Active shelters with outstanding requests" error={errors.shelterId?.message}>
          {(control) => (
            <NativeSelect
              {...control}
              {...form.register('shelterId', {
                onChange: (event: { target: { value: string } }) => {
                  const own = requests.filter((r) => r.shelterId === event.target.value)
                  chooseRequest(own.length === 1 ? own[0] : undefined)
                },
              })}
            >
              <option value="">Choose a shelter</option>
              {shelters.map((s) => (
                <option key={s.shelterId} value={s.shelterId}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        {shelter && (
          <DetailList>
            <Detail term="Address">{addressOf(shelter)}</Detail>
          </DetailList>
        )}
      </Step>

      <Step number={3} title="Supply request">
        {shelter ? (
          <fieldset className="grid gap-2" aria-invalid={Boolean(errors.requestId)}>
            <legend className="sr-only">Supply request</legend>
            {requests
              .filter((r) => r.shelterId === shelter.shelterId)
              .sort(byPriority)
              .map((r) => (
                <label
                  key={r.requestId}
                  className={cn('flex cursor-pointer items-start gap-3 rounded-md border p-3 hover:bg-slate-50', r === request && 'border-primary bg-amber-50/50')}
                >
                  <input
                    type="radio"
                    name="request"
                    className="mt-1 accent-primary"
                    checked={r === request}
                    onChange={() => chooseRequest(r)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center justify-between gap-x-3">
                      <span className="font-medium">{ITEM_LABELS[r.itemType]}</span>
                      <Urgency urgency={r.urgency} />
                    </span>
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      {formatNumber(r.openQuantity)} outstanding of {formatNumber(r.requestedQuantity)} requested, {formatNumber(r.committedQuantity)} committed,{' '}
                      {formatNumber(r.fulfilledQuantity)} fulfilled
                    </span>
                    {centre && (
                      <span className={cn('block text-xs tabular-nums', availableAt(centre.centreId, r.itemType) === 0 ? 'text-red-700' : 'text-muted-foreground')}>
                        {formatNumber(availableAt(centre.centreId, r.itemType))} available at {centre.name}
                      </span>
                    )}
                  </span>
                </label>
              ))}
          </fieldset>
        ) : (
          <p className="text-muted-foreground">Choose a shelter to see what it needs.</p>
        )}
        {errors.requestId && <p className="text-xs text-destructive">{errors.requestId.message}</p>}
      </Step>

      <Step number={4} title="Delivery">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={request ? `Quantity of ${ITEM_LABELS[request.itemType].toLowerCase()}` : 'Quantity'}
            hint={request && available !== undefined ? `At most ${formatNumber(Math.min(request.openQuantity, available))}` : undefined}
            error={errors.quantity?.message}
          >
            {(control) => <Input {...control} {...form.register('quantity')} inputMode="numeric" autoComplete="off" />}
          </Field>
          <Field label="Carrying capacity needed" optional hint="Number of items. The quantity when left empty." error={errors.requiredCapacity?.message}>
            {(control) => <Input {...control} {...form.register('requiredCapacity')} inputMode="numeric" autoComplete="off" />}
          </Field>
          <Field label="Priority" hint="Taken from the request. Change it if needed." error={errors.priority?.message}>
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
            {(control) => <Input {...control} {...form.register('requiredBy')} type="datetime-local" min={toLocalInput(new Date())} />}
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
      </Step>
      <FormActions submit="Review order" submitting={false} onCancel={() => void navigate(ORDERS)} />
    </form>
  )
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <Panel title={`${number}. ${title}`}>
      <div className="grid gap-4 p-4">{children}</div>
    </Panel>
  )
}
