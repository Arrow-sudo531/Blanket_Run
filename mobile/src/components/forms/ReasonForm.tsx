import { View } from 'react-native'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { useOnline } from '@/hooks/useOnline'
import { failureMessage } from '@/hooks/useAction'
import { useZodForm } from '@/hooks/useZodForm'
import { reasonSchema } from '@/schemas'
import type { ApiError } from '@/services/apiClient'
import { space } from '@/theme'
import { TextField } from './TextField'

interface ReasonFormProps {
  label: string
  submit: string
  busy: boolean
  error: ApiError | null
  onSubmit: (reason: string) => void
}

export function ReasonForm({ label, submit, busy, error, onSubmit }: ReasonFormProps) {
  const online = useOnline()
  const { control, handleSubmit, unplacedError } = useZodForm(reasonSchema, { reason: '' }, error)
  return (
    <View style={{ gap: space.lg }}>
      <TextField control={control} name="reason" label={label} multiline maxLength={500} />
      {unplacedError && <Banner tone="critical">{failureMessage(unplacedError)}</Banner>}
      <Button label={submit} variant="destructive" busy={busy} disabled={!online} onPress={handleSubmit(({ reason }) => onSubmit(reason))} />
    </View>
  )
}
