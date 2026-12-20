import { zodResolver } from '@hookform/resolvers/zod'
import { cn } from 'cn'
import { Plus, X } from 'lucide-react'
import { useFieldArray, useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Field, FormError } from '@/components/common/Field'
import { FormActions } from '@/components/common/FormActions'
import { NativeSelect } from '@/components/common/NativeSelect'
import { Panel } from '@/components/common/Panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ITEM_LABELS, ITEM_TYPES } from '@/features/inventory/labels'
import { URGENCY_LABELS } from '@/features/shelters/labels'
import { useCreateRequests } from '@/features/shelters/queries'
import { usePortal } from '@/hooks/usePortal'
import { useSubmission } from '@/hooks/useSubmission'
import { requestSchema } from '@/schemas/shelters'
import type { Shelter } from '@/types/api'
import { formatNumber, toLocalInput } from '@/utils/format'

interface RequestFormProps {
  /** Active shelters the user may request for. With just one, there is nothing to choose. */
  shelters: Shelter[]
  shelterId?: string
}

type Input_ = z.input<typeof requestSchema>
const BLANK_ITEM = { requestedQuantity: '' } as Input_['items'][number]

export function RequestForm({ shelters, shelterId }: RequestFormProps) {
  const create = useCreateRequests()
  const navigate = useNavigate()
  const portal = usePortal()
  const preselected = shelters.length === 1 ? shelters[0].shelterId : shelters.find((s) => s.shelterId === shelterId)?.shelterId
  const form = useForm<Input_, unknown, z.output<typeof requestSchema>>({
    resolver: zodResolver(requestSchema),
    defaultValues: { shelterId: preselected ?? '', items: [BLANK_ITEM], urgency: 'NORMAL', requiredBy: '', reason: '', notes: '' },
  })
  const items = useFieldArray({ control: form.control, name: 'items' })
  const { submit, error } = useSubmission(form, async (values, key) => {
    const { items: saved } = await create.mutateAsync({
      key,
      body: { ...values, requiredBy: values.requiredBy ? new Date(values.requiredBy).toISOString() : null },
    })
    toast.success(saved.length === 1 ? 'Supply request created' : `${formatNumber(saved.length)} supply requests created`, {
      description: saved.map((r) => `${formatNumber(r.requestedQuantity)} ${ITEM_LABELS[r.itemType].toLowerCase()}`).join(', '),
    })
    void navigate(saved.length === 1 ? `${portal.requests}/${saved[0].requestId}` : portal.requests)
  })
  const { errors, isSubmitting } = form.formState

  return (
    <Panel className="max-w-3xl p-4">
      <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-5">
        {portal.admin ? (
          <Field label="Shelter" error={errors.shelterId?.message}>
            {(control) => (
              <NativeSelect {...control} {...form.register('shelterId')}>
                <option value="">Choose a shelter</option>
                {shelters.map((shelter) => (
                  <option key={shelter.shelterId} value={shelter.shelterId}>
                    {shelter.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
        ) : (
          <p>
            For <span className="font-medium">{shelters[0].name}</span>
          </p>
        )}

        <fieldset className="grid gap-3">
          <legend className="mb-2 font-medium">Supplies needed</legend>
          {items.fields.map((field, index) => (
            <div key={field.id} className={cn('grid gap-3', items.fields.length > 1 ? 'grid-cols-[1fr_5rem_2.25rem] sm:grid-cols-[1fr_7rem_2.25rem]' : 'grid-cols-[1fr_7rem]')}>
              <Field label="Item category" error={errors.items?.[index]?.itemType?.message}>
                {(control) => (
                  <NativeSelect {...control} {...form.register(`items.${index}.itemType`)}>
                    <option value="">Choose an item</option>
                    {ITEM_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {ITEM_LABELS[type]}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
              <Field label="Quantity" error={errors.items?.[index]?.requestedQuantity?.message}>
                {(control) => <Input {...control} {...form.register(`items.${index}.requestedQuantity`)} inputMode="numeric" autoComplete="off" />}
              </Field>
              {items.fields.length > 1 && (
                <Button type="button" variant="ghost" size="icon" className="mt-5" onClick={() => items.remove(index)} aria-label={`Remove item ${index + 1}`}>
                  <X />
                </Button>
              )}
            </div>
          ))}
          {items.fields.length < ITEM_TYPES.length && (
            <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => items.append(BLANK_ITEM)}>
              <Plus />
              Add another item
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            Enter what is needed beyond what the shelter already has. Each item is tracked as a request of its own.
          </p>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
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
          <Field label="Required by" optional error={errors.requiredBy?.message}>
            {(control) => <Input {...control} {...form.register('requiredBy')} type="datetime-local" min={toLocalInput(new Date())} />}
          </Field>
        </div>
        <Field label="Reason" error={errors.reason?.message}>
          {(control) => <Textarea {...control} {...form.register('reason')} rows={2} />}
        </Field>
        <Field label="Notes" optional error={errors.notes?.message}>
          {(control) => <Textarea {...control} {...form.register('notes')} rows={2} />}
        </Field>
        <FormError message={error} />
        <FormActions submit="Create request" submitting={isSubmitting} onCancel={() => void navigate(portal.requests)} />
      </form>
    </Panel>
  )
}
