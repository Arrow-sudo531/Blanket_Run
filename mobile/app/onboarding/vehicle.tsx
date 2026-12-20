import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { Controller } from 'react-hook-form'
import { AppText } from '@/components/common/AppText'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { Screen } from '@/components/common/Screen'
import { Choices } from '@/components/forms/Choices'
import { TextField } from '@/components/forms/TextField'
import { useAuth } from '@/features/auth/AuthProvider'
import { options, VEHICLE_LABELS } from '@/features/deliveries/labels'
import { useApplicationDraft } from '@/features/volunteers/ApplicationDraft'
import { useApply } from '@/features/volunteers/queries'
import { failureMessage } from '@/hooks/useAction'
import { useOnline } from '@/hooks/useOnline'
import { useZodForm } from '@/hooks/useZodForm'
import { vehicleSchema } from '@/schemas'
import { colors } from '@/theme'

export default function VehicleStep() {
  const { state, reload } = useAuth()
  const router = useRouter()
  const online = useOnline()
  const [draft] = useApplicationDraft()
  const apply = useApply()
  const before = state.status === 'applicant' ? state.application.volunteer : null
  const { control, handleSubmit, unplacedError } = useZodForm(
    vehicleSchema,
    { vehicleType: before?.vehicleType, carryingCapacity: before ? String(before.carryingCapacity) : '' },
    apply.error,
  )
  useEffect(() => {
    // Opened by a link, without the first step.
    if (!draft) router.replace('/onboarding/profile')
  }, [draft, router])

  const submit = handleSubmit(async (values) => {
    if (!draft) return
    if (await apply.run({ ...draft, ...values, version: before?.version ?? 0 })) {
      await reload()
      router.dismissAll()
      router.replace('/onboarding/approval')
    }
  })
  return (
    <Screen footer={<Button label="Send application" busy={apply.busy} disabled={!online} onPress={() => void submit()} />}>
      <AppText color={colors.muted}>Step 2 of 2. You are only offered deliveries that fit.</AppText>
      <Controller
        control={control}
        name="vehicleType"
        render={({ field, fieldState }) => (
          <Choices label="Vehicle" options={options(VEHICLE_LABELS)} value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
        )}
      />
      <TextField
        control={control}
        name="carryingCapacity"
        label="Most items you can carry at once"
        hint="Count folded blankets. Once you are approved, only a coordinator can change this."
        inputMode="numeric"
        maxLength={6}
      />
      {unplacedError && <Banner tone="critical">{failureMessage(unplacedError)}</Banner>}
    </Screen>
  )
}
