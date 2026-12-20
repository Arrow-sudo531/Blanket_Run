import { useRouter } from 'expo-router'
import { AppText } from '@/components/common/AppText'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { Screen } from '@/components/common/Screen'
import { Fact, Surface } from '@/components/common/Surface'
import { TextField } from '@/components/forms/TextField'
import { useAuth } from '@/features/auth/AuthProvider'
import { useApplicationDraft } from '@/features/volunteers/ApplicationDraft'
import { useZodForm } from '@/hooks/useZodForm'
import { contactSchema } from '@/schemas'
import { colors } from '@/theme'

export default function ProfileStep() {
  const { state, signOut } = useAuth()
  const router = useRouter()
  const [draft, setDraft] = useApplicationDraft()
  const application = state.status === 'applicant' ? state.application : null
  const before = draft ?? application?.volunteer
  const { control, handleSubmit } = useZodForm(contactSchema, {
    contactNumber: before?.contactNumber ?? '',
    serviceArea: before?.serviceArea ?? '',
  })
  if (!application) return null
  return (
    <Screen
      footer={
        <Button
          label="Continue"
          disabled={!application.open}
          onPress={handleSubmit((values) => {
            setDraft(values)
            router.push('/onboarding/vehicle')
          })}
        />
      }
    >
      <AppText color={colors.muted}>Step 1 of 2. Coordinators use this to reach you about a delivery.</AppText>
      {!application.open && <Banner tone="critical">WarmMesh is not taking new volunteers at the moment.</Banner>}
      <Surface>
        <Fact label="Name">{application.name}</Fact>
        <Fact label="Email">{application.email}</Fact>
      </Surface>
      <TextField control={control} name="contactNumber" label="Phone number" inputMode="tel" autoComplete="tel" />
      <TextField control={control} name="serviceArea" label="Service area" hint="The districts or neighbourhoods where you can deliver." maxLength={200} />
      <Button label="Sign out" variant="plain" onPress={() => void signOut()} />
    </Screen>
  )
}
