import { useRouter } from 'expo-router'
import { useState } from 'react'
import { AppText } from '@/components/common/AppText'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { Screen } from '@/components/common/Screen'
import { TextField } from '@/components/forms/TextField'
import { useAuth } from '@/features/auth/AuthProvider'
import { useAuthStep } from '@/features/auth/useAuthStep'
import { useZodForm } from '@/hooks/useZodForm'
import { emailSchema, resetSchema } from '@/schemas'

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState<string | null>(null)
  return <Screen>{email ? <Reset email={email} /> : <Request onSent={setEmail} />}</Screen>
}

function Request({ onSent }: { onSent: (email: string) => void }) {
  const { requestPasswordReset } = useAuth()
  const { run, busy, error } = useAuthStep()
  const { control, handleSubmit } = useZodForm(emailSchema, { email: '' })
  return (
    <>
      <AppText>Enter the email address of your account. We send a code to it if the account exists.</AppText>
      <TextField control={control} name="email" label="Email" inputMode="email" autoCapitalize="none" autoComplete="email" />
      {error && <Banner tone="critical">{error}</Banner>}
      <Button
        label="Send the code"
        busy={busy}
        onPress={handleSubmit(({ email }) =>
          run(async () => {
            await requestPasswordReset(email)
            onSent(email)
          }),
        )}
      />
    </>
  )
}

function Reset({ email }: { email: string }) {
  const { resetPassword } = useAuth()
  const router = useRouter()
  const { run, busy, error } = useAuthStep()
  const [done, setDone] = useState(false)
  const { control, handleSubmit } = useZodForm(resetSchema, { code: '', password: '', confirm: '' })
  if (done) {
    return (
      <>
        <Banner tone="good" title="Password changed">
          You can now sign in with it.
        </Banner>
        <Button label="Sign in" onPress={() => router.replace('/login')} />
      </>
    )
  }
  return (
    <>
      <AppText>{`If ${email} has an account, a code is on its way.`}</AppText>
      <TextField control={control} name="code" label="Code" inputMode="numeric" autoComplete="one-time-code" />
      <TextField control={control} name="password" label="New password" hint="At least 12 characters, with a capital letter and a number." secureTextEntry autoCapitalize="none" autoComplete="new-password" />
      <TextField control={control} name="confirm" label="Repeat the password" secureTextEntry autoCapitalize="none" autoComplete="new-password" />
      {error && <Banner tone="critical">{error}</Banner>}
      <Button
        label="Change password"
        busy={busy}
        onPress={handleSubmit(({ code, password }) =>
          run(async () => {
            await resetPassword(email, code, password)
            setDone(true)
          }),
        )}
      />
    </>
  )
}
