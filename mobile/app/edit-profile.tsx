import { useRouter } from 'expo-router'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { Screen } from '@/components/common/Screen'
import { QueryView } from '@/components/common/States'
import { TextField } from '@/components/forms/TextField'
import { useUpdateVolunteer, useVolunteer } from '@/features/volunteers/queries'
import { failureMessage } from '@/hooks/useAction'
import { useOnline } from '@/hooks/useOnline'
import { useZodForm } from '@/hooks/useZodForm'
import { contactSchema } from '@/schemas'
import type { Volunteer } from '@/types/api'

export default function EditProfileScreen() {
  return (
    <Screen>
      <QueryView query={useVolunteer()}>{(volunteer) => <ContactForm volunteer={volunteer} />}</QueryView>
    </Screen>
  )
}

function ContactForm({ volunteer }: { volunteer: Volunteer }) {
  const router = useRouter()
  const online = useOnline()
  const { run, busy, error } = useUpdateVolunteer()
  const { control, handleSubmit, unplacedError } = useZodForm(
    contactSchema,
    { contactNumber: volunteer.contactNumber, serviceArea: volunteer.serviceArea ?? '' },
    error,
  )
  return (
    <>
      <TextField control={control} name="contactNumber" label="Phone number" inputMode="tel" autoComplete="tel" />
      <TextField control={control} name="serviceArea" label="Service area" maxLength={200} />
      {unplacedError && <Banner tone="critical">{failureMessage(unplacedError)}</Banner>}
      <Button
        label="Save"
        busy={busy}
        disabled={!online}
        onPress={handleSubmit(async (values) => {
          if (await run({ ...values, version: volunteer.version })) router.back()
        })}
      />
    </>
  )
}
