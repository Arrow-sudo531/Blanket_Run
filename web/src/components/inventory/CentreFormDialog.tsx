import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Field, FormError } from '@/components/common/Field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useCreateCentre, useUpdateCentre } from '@/features/inventory/queries'
import { useSubmission } from '@/hooks/useSubmission'
import { centreSchema } from '@/schemas/inventory'
import type { Centre } from '@/types/api'

interface CentreFormDialogProps {
  open: boolean
  /** The centre to edit; leave out to register a new one. */
  centre?: Centre
  onClose: () => void
}

export function CentreFormDialog({ open, centre, onClose }: CentreFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{centre ? 'Edit centre' : 'Add collection centre'}</DialogTitle>
          <DialogDescription>
            {centre ? 'Changes are recorded in the audit history.' : 'A new centre can receive donations straight away.'}
          </DialogDescription>
        </DialogHeader>
        <CentreForm centre={centre} onDone={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function CentreForm({ centre, onDone }: { centre?: Centre; onDone: () => void }) {
  const create = useCreateCentre()
  const update = useUpdateCentre()
  const form = useForm<z.input<typeof centreSchema>, unknown, z.output<typeof centreSchema>>({
    resolver: zodResolver(centreSchema),
    defaultValues: {
      name: centre?.name ?? '',
      address: centre?.address ?? '',
      latitude: centre ? String(centre.latitude) : '',
      longitude: centre ? String(centre.longitude) : '',
      coordinatorName: centre?.coordinatorName ?? '',
      contactNumber: centre?.contactNumber ?? '',
      pickupHours: centre?.pickupHours ?? { open: '09:00', close: '17:00' },
    },
  })
  const { submit, error } = useSubmission(form, async (values, key) => {
    const saved = centre
      ? await update.mutateAsync({ centreId: centre.centreId, body: { ...values, version: centre.version } })
      : await create.mutateAsync({ body: values, key })
    toast.success(centre ? 'Centre updated' : 'Centre added', { description: saved.name })
    onDone()
  })
  const { errors, isSubmitting } = form.formState

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label="Centre name" error={errors.name?.message} className="sm:col-span-2">
        {(control) => <Input {...control} {...form.register('name')} autoComplete="off" />}
      </Field>
      <Field label="Address" error={errors.address?.message} className="sm:col-span-2">
        {(control) => <Input {...control} {...form.register('address')} autoComplete="off" />}
      </Field>
      <Field label="Latitude" error={errors.latitude?.message}>
        {(control) => <Input {...control} {...form.register('latitude')} autoComplete="off" />}
      </Field>
      <Field label="Longitude" error={errors.longitude?.message}>
        {(control) => <Input {...control} {...form.register('longitude')} autoComplete="off" />}
      </Field>
      <Field label="Coordinator name" error={errors.coordinatorName?.message}>
        {(control) => <Input {...control} {...form.register('coordinatorName')} autoComplete="off" />}
      </Field>
      <Field label="Contact number" error={errors.contactNumber?.message}>
        {(control) => <Input {...control} {...form.register('contactNumber')} type="tel" autoComplete="off" />}
      </Field>
      <Field label="Pickup opens" error={errors.pickupHours?.open?.message}>
        {(control) => <Input {...control} {...form.register('pickupHours.open')} type="time" />}
      </Field>
      <Field label="Pickup closes" error={errors.pickupHours?.close?.message}>
        {(control) => <Input {...control} {...form.register('pickupHours.close')} type="time" />}
      </Field>
      <div className="grid gap-4 sm:col-span-2">
        <FormError message={error} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDone} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="animate-spin" />}
            {centre ? 'Save changes' : 'Add centre'}
          </Button>
        </DialogFooter>
      </div>
    </form>
  )
}
