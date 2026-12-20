import { zodResolver } from '@hookform/resolvers/zod'
import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useForm, type FieldErrors, type UseFormRegister } from 'react-hook-form'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Field } from '@/components/common/Field'
import { FormActions } from '@/components/common/FormActions'
import { FormDialog } from '@/components/common/FormDialog'
import { NativeSelect } from '@/components/common/NativeSelect'
import { SubmissionError } from '@/components/common/SubmissionError'
import { Versioned } from '@/components/common/Versioned'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { dispatchApi } from '@/features/dispatch/api'
import { AVAILABILITY_LABELS, VEHICLE_LABELS } from '@/features/dispatch/labels'
import { useRegisterVolunteer, useUpdateVolunteer } from '@/features/dispatch/queries'
import { useSubmission } from '@/hooks/useSubmission'
import { editVolunteerSchema, registerVolunteerSchema } from '@/schemas/dispatch'
import type { Volunteer, VolunteerApproval } from '@/types/api'

export type VolunteerDialog = 'edit' | 'approve' | 'deactivate'

type Register = z.input<typeof registerVolunteerSchema>
type Edit = z.input<typeof editVolunteerSchema>

export function RegisterVolunteerButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <UserPlus />
        Register volunteer
      </Button>
      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Register volunteer"
        description="The volunteer needs a sign-in account first, and it must not be in use for anything else. Registering gives that account the volunteer role."
      >
        <RegisterForm onDone={() => setOpen(false)} />
      </FormDialog>
    </>
  )
}

function RegisterForm({ onDone }: { onDone: () => void }) {
  const save = useRegisterVolunteer()
  const form = useForm<Register, unknown, z.output<typeof registerVolunteerSchema>>({
    resolver: zodResolver(registerVolunteerSchema),
    defaultValues: { email: '', contactNumber: '', carryingCapacity: '', serviceArea: '', approve: true },
  })
  const submission = useSubmission(form, async ({ approve, ...values }, key) => {
    const saved = await save.mutateAsync({ key, body: { ...values, approvalStatus: approve ? 'APPROVED' : 'PENDING' } })
    toast.success('Volunteer registered', { description: saved.name })
    onDone()
  })
  const { errors, isSubmitting } = form.formState
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      <Field label="Email of the sign-in account" error={errors.email?.message}>
        {(control) => <Input {...control} {...form.register('email')} type="email" autoComplete="off" />}
      </Field>
      {/* Both forms have these fields, with the same names and types. */}
      <DetailFields register={form.register as unknown as UseFormRegister<Edit>} errors={errors} />
      <label className="flex items-center gap-2">
        <input type="checkbox" className="size-4 accent-primary" {...form.register('approve')} />
        Approve now, so that they can claim deliveries
      </label>
      <SubmissionError {...submission} reload={() => undefined} />
      <FormActions submit="Register volunteer" submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}

function DetailFields({ register, errors }: { register: UseFormRegister<Edit>; errors: FieldErrors<Edit> }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact number" error={errors.contactNumber?.message}>
          {(control) => <Input {...control} {...register('contactNumber')} type="tel" autoComplete="off" />}
        </Field>
        <Field label="Vehicle" error={errors.vehicleType?.message}>
          {(control) => (
            <NativeSelect {...control} {...register('vehicleType')}>
              <option value="">Choose a vehicle</option>
              {Object.entries(VEHICLE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Carrying capacity" hint="The most items they can carry at once" error={errors.carryingCapacity?.message}>
          {(control) => <Input {...control} {...register('carryingCapacity')} inputMode="numeric" autoComplete="off" />}
        </Field>
        <Field label="Service area" optional error={errors.serviceArea?.message}>
          {(control) => <Input {...control} {...register('serviceArea')} autoComplete="off" />}
        </Field>
      </div>
    </>
  )
}

interface VolunteerDialogsProps {
  volunteer: Volunteer | undefined
  dialog: VolunteerDialog | null
  onClose: () => void
}

export function VolunteerDialogs({ volunteer, dialog, onClose }: VolunteerDialogsProps) {
  if (!volunteer || !dialog) return null
  const { name } = volunteer
  const text = {
    edit: { title: 'Edit volunteer', description: `${name}. Earlier values stay in the history.` },
    approve: { title: 'Approve volunteer', description: `${name} will be able to see and claim delivery orders that fit their vehicle.` },
    deactivate: { title: 'Deactivate volunteer', description: `${name} will no longer see or claim delivery orders. Their history is kept, and you can approve them again.` },
  }[dialog]
  return (
    <FormDialog open onClose={onClose} {...text}>
      <Versioned record={volunteer} load={() => dispatchApi.volunteer(volunteer.volunteerId)}>
        {(record, reload) =>
          dialog === 'edit' ? (
            <EditForm volunteer={record} reload={reload} onDone={onClose} />
          ) : (
            <ApprovalForm volunteer={record} reload={reload} onDone={onClose} approval={dialog === 'approve' ? 'APPROVED' : 'INACTIVE'} />
          )
        }
      </Versioned>
    </FormDialog>
  )
}

interface FormProps {
  volunteer: Volunteer
  reload: () => void
  onDone: () => void
}

function EditForm({ volunteer, reload, onDone }: FormProps) {
  const update = useUpdateVolunteer()
  const form = useForm<Edit, unknown, z.output<typeof editVolunteerSchema>>({
    resolver: zodResolver(editVolunteerSchema),
    defaultValues: {
      contactNumber: volunteer.contactNumber,
      vehicleType: volunteer.vehicleType,
      carryingCapacity: String(volunteer.carryingCapacity),
      serviceArea: volunteer.serviceArea ?? '',
      availability: volunteer.availability,
    },
  })
  const submission = useSubmission(form, async (values) => {
    await update.mutateAsync({ id: volunteer.volunteerId, body: { ...values, version: volunteer.version } })
    toast.success('Volunteer updated', { description: volunteer.name })
    onDone()
  })
  const { errors, isSubmitting } = form.formState
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      <DetailFields register={form.register} errors={errors} />
      <Field label="Availability" hint="Volunteers can change this themselves." error={errors.availability?.message}>
        {(control) => (
          <NativeSelect {...control} {...form.register('availability')}>
            {Object.entries(AVAILABILITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit="Save changes" submitting={isSubmitting} onCancel={onDone} />
    </form>
  )
}

function ApprovalForm({ volunteer, reload, onDone, approval }: FormProps & { approval: VolunteerApproval }) {
  const update = useUpdateVolunteer()
  const form = useForm()
  const approve = approval === 'APPROVED'
  const submission = useSubmission(form, async () => {
    await update.mutateAsync({ id: volunteer.volunteerId, body: { approvalStatus: approval, version: volunteer.version } })
    toast.success(approve ? 'Volunteer approved' : 'Volunteer deactivated', { description: volunteer.name })
    onDone()
  })
  return (
    <form onSubmit={(event) => void submission.submit(event)} className="grid gap-4">
      <SubmissionError {...submission} reload={reload} />
      <FormActions submit={approve ? 'Approve' : 'Deactivate'} submitting={form.formState.isSubmitting} onCancel={onDone} destructive={!approve} />
    </form>
  )
}
