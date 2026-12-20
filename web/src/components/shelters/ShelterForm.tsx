import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import type { z } from 'zod'
import { FormActions } from '@/components/common/FormActions'
import { SubmissionError } from '@/components/common/SubmissionError'
import { useUpdateShelter } from '@/features/shelters/queries'
import { useSubmission } from '@/hooks/useSubmission'
import { shelterSchema } from '@/schemas/shelters'
import type { Shelter } from '@/types/api'
import { FieldsNeedAttention, ShelterFields, shelterValues, type ShelterFormValues } from './ShelterFields'

interface ShelterFormProps {
  shelter: Shelter
  /** Managers may change only how their shelter is described and reached. */
  contactOnly?: boolean
  reload?: () => void
  onSaved: (shelter: Shelter) => void
  onCancel: () => void
}

export function ShelterForm({ shelter, contactOnly = false, reload = () => {}, onSaved, onCancel }: ShelterFormProps) {
  const update = useUpdateShelter()
  const form = useForm<ShelterFormValues, unknown, z.output<typeof shelterSchema>>({
    resolver: zodResolver(shelterSchema),
    // Supplies are reported elsewhere.
    defaultValues: shelterValues({ ...shelter, stock: [] }),
  })
  const submission = useSubmission(form, async (values) => {
    const { currentOccupancy: _current, expectedOccupancy: _expected, stock: _stock, ...profile } = values
    const { description, managerName, managerEmail, contactNumber, deliveryHours } = profile
    const changes = contactOnly ? { description, managerName, managerEmail, contactNumber, deliveryHours } : profile
    const saved = await update.mutateAsync({ id: shelter.shelterId, body: { ...changes, version: shelter.version } })
    toast.success('Shelter updated', { description: saved.name })
    onSaved(saved)
  })

  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid max-w-4xl gap-4">
      <ShelterFields form={form} mode={contactOnly ? 'contact' : 'edit'} />
      <SubmissionError {...submission} reload={reload} />
      <FieldsNeedAttention show={Object.keys(form.formState.errors).length > 0 && !submission.error} />
      <FormActions submit="Save changes" submitting={form.formState.isSubmitting} onCancel={onCancel} />
    </form>
  )
}
