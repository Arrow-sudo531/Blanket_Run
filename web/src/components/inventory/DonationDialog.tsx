import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, Plus } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Field, FormError } from '@/components/common/Field'
import { NativeSelect } from '@/components/common/NativeSelect'
import { EmptyState, ErrorState, RowSkeletons } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { CONDITION_LABELS, CONDITIONS, ITEM_LABELS, ITEM_TYPES } from '@/features/inventory/labels'
import { useCentres, useRegisterDonation } from '@/features/inventory/queries'
import { useSubmission } from '@/hooks/useSubmission'
import { donationSchema } from '@/schemas/inventory'
import type { Centre } from '@/types/api'
import { formatNumber, todayIso } from '@/utils/format'

export function AddDonationButton({ centreId }: { centreId?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus />
          Add donation
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add donation</DialogTitle>
          <DialogDescription>The quantity is added to available stock at the chosen centre.</DialogDescription>
        </DialogHeader>
        <DonationFormLoader centreId={centreId} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function DonationFormLoader({ centreId, onDone }: { centreId?: string; onDone: () => void }) {
  const { data, error, refetch } = useCentres()
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} />
  if (!data) return <RowSkeletons count={5} />
  const active = data.filter((centre) => centre.status === 'ACTIVE').sort((a, b) => a.name.localeCompare(b.name))
  if (active.length === 0) {
    return (
      <EmptyState title="No active collection centres">
        <p>A donation has to be received at an active centre.</p>
        <Button asChild variant="outline" className="mt-3" onClick={onDone}>
          <Link to="/admin/inventory/centres">Go to collection centres</Link>
        </Button>
      </EmptyState>
    )
  }
  return <DonationForm centres={active} centreId={centreId} onDone={onDone} />
}

interface DonationFormProps {
  centres: Centre[]
  centreId?: string
  onDone: () => void
}

export function DonationForm({ centres, centreId, onDone }: DonationFormProps) {
  const register = useRegisterDonation()
  const form = useForm<z.input<typeof donationSchema>, unknown, z.output<typeof donationSchema>>({
    resolver: zodResolver(donationSchema),
    defaultValues: {
      centreId: centres.some((centre) => centre.centreId === centreId) ? centreId : '',
      quantity: '',
      receivedAt: todayIso(),
      donorName: '',
      notes: '',
    },
  })
  const { submit, error } = useSubmission(form, async (values, key) => {
    const donation = await register.mutateAsync({ body: values, key })
    toast.success(`${formatNumber(donation.quantity)} ${ITEM_LABELS[donation.itemType].toLowerCase()} added`, {
      description: `${donation.donationId} at ${donation.centreName}`,
    })
    onDone()
  })
  const { errors, isSubmitting } = form.formState

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-4">
      <Field label="Collection centre" error={errors.centreId?.message}>
        {(control) => (
          <NativeSelect {...control} {...form.register('centreId')}>
            <option value="">Choose a centre</option>
            {centres.map((centre) => (
              <option key={centre.centreId} value={centre.centreId}>
                {centre.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Item category" error={errors.itemType?.message}>
          {(control) => (
            <NativeSelect {...control} {...form.register('itemType')}>
              <option value="">Choose an item</option>
              {ITEM_TYPES.map((type) => (
                <option key={type} value={type}>
                  {ITEM_LABELS[type]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Quantity" error={errors.quantity?.message}>
          {(control) => <Input {...control} {...form.register('quantity')} inputMode="numeric" autoComplete="off" />}
        </Field>
        <Field label="Item condition" error={errors.condition?.message}>
          {(control) => (
            <NativeSelect {...control} {...form.register('condition')}>
              <option value="">Choose a condition</option>
              {CONDITIONS.map((condition) => (
                <option key={condition} value={condition}>
                  {CONDITION_LABELS[condition]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Received date" error={errors.receivedAt?.message}>
          {(control) => <Input {...control} {...form.register('receivedAt')} type="date" max={todayIso()} />}
        </Field>
      </div>
      <Field label="Donor or source" optional error={errors.donorName?.message}>
        {(control) => <Input {...control} {...form.register('donorName')} autoComplete="off" />}
      </Field>
      <Field label="Notes" optional error={errors.notes?.message}>
        {(control) => <Textarea {...control} {...form.register('notes')} rows={2} />}
      </Field>
      <FormError message={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />}
          {isSubmitting ? 'Adding' : 'Add donation'}
        </Button>
      </DialogFooter>
    </form>
  )
}
