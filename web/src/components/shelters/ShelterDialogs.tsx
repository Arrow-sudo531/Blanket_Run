import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Field, FormError } from '@/components/common/Field'
import { FormActions } from '@/components/common/FormActions'
import { FormDialog } from '@/components/common/FormDialog'
import { SubmissionError } from '@/components/common/SubmissionError'
import { Versioned } from '@/components/common/Versioned'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { shelterApi } from '@/features/shelters/api'
import { useReportOccupancy, useReportStock, useUpdateShelter } from '@/features/shelters/queries'
import { useSubmission } from '@/hooks/useSubmission'
import { occupancySchema, suppliesSchema } from '@/schemas/shelters'
import type { Shelter } from '@/types/api'
import { formatDateTime, formatNumber } from '@/utils/format'
import { CapacityWarning } from './CapacityWarning'

export type ShelterDialog = 'occupancy' | 'supplies' | 'status'

interface ShelterDialogsProps {
  shelter: Shelter | undefined
  /** The dialog to show, if any. */
  dialog: ShelterDialog | null
  onClose: () => void
}

interface FormProps {
  shelter: Shelter
  reload: () => void
  onDone: () => void
}

/** Quick updates for one shelter, used from the directory, the details page and the manager's pages. */
export function ShelterDialogs({ shelter, dialog, onClose }: ShelterDialogsProps) {
  if (!shelter) return null
  const load = () => shelterApi.shelter(shelter.shelterId)
  return (
    <>
      <FormDialog
        open={dialog === 'occupancy'}
        onClose={onClose}
        title="Update occupancy"
        description={`${shelter.name}, last reported ${formatDateTime(shelter.occupancyUpdatedAt)}. The change is kept in the history.`}
      >
        <Versioned record={shelter} load={load}>
          {(record, reload) => <OccupancyForm shelter={record} reload={reload} onDone={onClose} />}
        </Versioned>
      </FormDialog>
      <FormDialog
        open={dialog === 'supplies'}
        onClose={onClose}
        title="Update on-site supplies"
        description={`What ${shelter.name} has ready to use. Saving confirms every quantity shown as current. It does not change collection centre stock. Verified deliveries are already included. Leave out supplies that arrived but are not verified yet, because verifying adds them.`}
      >
        <Versioned record={shelter} load={load}>
          {(record, reload) => <SuppliesForm shelter={record} reload={reload} onDone={onClose} />}
        </Versioned>
      </FormDialog>
      <FormDialog
        open={dialog === 'status'}
        onClose={onClose}
        title={shelter.status === 'ACTIVE' ? 'Deactivate shelter' : 'Activate shelter'}
        description={shelter.name}
      >
        <StatusForm shelter={shelter} onDone={onClose} />
      </FormDialog>
    </>
  )
}

function OccupancyForm({ shelter, reload, onDone }: FormProps) {
  const report = useReportOccupancy()
  const form = useForm<z.input<typeof occupancySchema>, unknown, z.output<typeof occupancySchema>>({
    resolver: zodResolver(occupancySchema),
    defaultValues: {
      currentOccupancy: String(shelter.currentOccupancy),
      expectedOccupancy: shelter.expectedOccupancy === null ? '' : String(shelter.expectedOccupancy),
    },
  })
  const submission = useSubmission(form, async (values) => {
    const saved = await report.mutateAsync({ id: shelter.shelterId, body: { ...values, version: shelter.version } })
    toast.success('Occupancy updated', { description: `${formatNumber(saved.currentOccupancy)} people at ${saved.name}` })
    onDone()
  })
  const { errors, isSubmitting } = form.formState
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      <Field label="Current occupants" error={errors.currentOccupancy?.message} hint={`Capacity is ${formatNumber(shelter.capacity)}.`}>
        {(control) => <Input {...control} {...form.register('currentOccupancy')} inputMode="numeric" autoComplete="off" />}
      </Field>
      <CapacityWarning occupants={form.watch('currentOccupancy')} capacity={shelter.capacity} />
      <Field label="Expected occupants" optional error={errors.expectedOccupancy?.message} hint="Your own estimate. Leave it blank to remove it.">
        {(control) => <Input {...control} {...form.register('expectedOccupancy')} inputMode="numeric" autoComplete="off" />}
      </Field>
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit="Save occupancy" submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}

function SuppliesForm({ shelter, reload, onDone }: FormProps) {
  const report = useReportStock()
  const form = useForm<z.input<typeof suppliesSchema>, unknown, z.output<typeof suppliesSchema>>({
    resolver: zodResolver(suppliesSchema),
    defaultValues: {
      items: shelter.stock.map(({ itemType, usableQuantity, reportedAt, version }) => ({
        itemType,
        version,
        usableQuantity: reportedAt ? String(usableQuantity) : '',
      })),
    },
  })
  const submission = useSubmission(form, async ({ items }) => {
    const known = items.flatMap(({ usableQuantity, ...item }) => (usableQuantity === null ? [] : [{ ...item, usableQuantity }]))
    if (known.length > 0) {
      await report.mutateAsync({ id: shelter.shelterId, body: { items: known } })
      toast.success('On-site supplies updated', { description: shelter.name })
    }
    onDone()
  })
  const { errors, isSubmitting } = form.formState
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {shelter.stock.map(({ itemType, reportedAt }, index) => (
          <Field
            key={itemType}
            label={ITEM_LABELS[itemType]}
            error={errors.items?.[index]?.usableQuantity?.message}
            hint={reportedAt ? `Reported ${formatDateTime(reportedAt)}` : 'Not reported yet'}
          >
            {(control) => <Input {...control} {...form.register(`items.${index}.usableQuantity`)} inputMode="numeric" autoComplete="off" />}
          </Field>
        ))}
      </div>
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit="Save supplies" submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}

function StatusForm({ shelter, onDone }: { shelter: Shelter; onDone: () => void }) {
  const update = useUpdateShelter()
  const active = shelter.status === 'ACTIVE'
  const save = () =>
    update.mutate(
      { id: shelter.shelterId, body: { status: active ? 'INACTIVE' : 'ACTIVE', version: shelter.version } },
      {
        onSuccess: (saved) => {
          toast.success(active ? 'Shelter deactivated' : 'Shelter activated', { description: saved.name })
          onDone()
        },
      },
    )
  return (
    <div className="grid gap-4">
      <p>
        {active
          ? `No new supply requests can be made while the shelter is inactive.${
              shelter.demand.activeRequests > 0
                ? ` Its ${formatNumber(shelter.demand.activeRequests)} active requests stay on record but no longer count as outstanding demand.`
                : ''
            } All of its records are kept, and you can activate it again at any time.`
          : 'The shelter can make supply requests again, and its active requests count as outstanding demand.'}
      </p>
      <FormError message={update.error?.message ?? null} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={update.isPending}>
          Cancel
        </Button>
        <Button variant={active ? 'destructive' : 'default'} onClick={save} disabled={update.isPending}>
          {update.isPending && <Loader2 className="animate-spin" />}
          {active ? 'Deactivate' : 'Activate'}
        </Button>
      </DialogFooter>
    </div>
  )
}
