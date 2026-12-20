import { useLocalSearchParams, useRouter } from 'expo-router'
import { useRef, useState } from 'react'
import { AppText } from '@/components/common/AppText'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { Screen } from '@/components/common/Screen'
import { TextField } from '@/components/forms/TextField'
import { useAuth } from '@/features/auth/AuthProvider'
import { useAuthStep } from '@/features/auth/useAuthStep'
import { useZodForm } from '@/hooks/useZodForm'
import { codeSchema, registerSchema } from '@/schemas'
import { colors } from '@/theme'

/** Creates an account without access. Applying as a volunteer comes after signing in. */
export default function RegisterScreen() {
  const { confirm } = useLocalSearchParams<{ confirm?: string }>()
  const { signUp, signIn } = useAuth()
  const router = useRouter()
  const { run, busy, error } = useAuthStep()
  // Kept in memory only, to sign in after the code was entered.
  const password = useRef<string | null>(null)
  const [pending, setPending] = useState<string | null>(confirm ?? null)
  const form = useZodForm(registerSchema, { name: '', email: '', password: '', confirm: '' })

  async function enter(email: string) {
    if (password.current) await signIn(email, password.current)
    else router.replace('/login')
  }

  if (pending) return <ConfirmEmail email={pending} onDone={() => enter(pending)} />
  return (
    <Screen>
      <AppText color={colors.muted}>A coordinator checks every volunteer before they can claim deliveries.</AppText>
      <TextField control={form.control} name="name" label="Full name" autoComplete="name" autoCapitalize="words" />
      <TextField control={form.control} name="email" label="Email" inputMode="email" autoCapitalize="none" autoComplete="email" />
      <TextField control={form.control} name="password" label="Password" hint="At least 12 characters, with a capital letter and a number." secureTextEntry autoCapitalize="none" autoComplete="new-password" />
      <TextField control={form.control} name="confirm" label="Repeat the password" secureTextEntry autoCapitalize="none" autoComplete="new-password" />
      {error && <Banner tone="critical">{error}</Banner>}
      <Button
        label="Create account"
        busy={busy}
        onPress={form.handleSubmit((values) =>
          run(async () => {
            password.current = values.password
            if ((await signUp(values.name, values.email, values.password)) === 'confirmEmail') setPending(values.email)
            else await enter(values.email)
          }),
        )}
      />
    </Screen>
  )
}

function ConfirmEmail({ email, onDone }: { email: string; onDone: () => Promise<void> }) {
  const { confirmEmail, resendCode } = useAuth()
  const { run, busy, error } = useAuthStep()
  const [sent, setSent] = useState(false)
  const { control, handleSubmit } = useZodForm(codeSchema, { code: '' })
  return (
    <Screen>
      <AppText>{`We sent a code to ${email}. Enter it to confirm that the address is yours.`}</AppText>
      <TextField control={control} name="code" label="Code" inputMode="numeric" autoComplete="one-time-code" />
      {error && <Banner tone="critical">{error}</Banner>}
      {sent && !error && <Banner tone="good">A new code is on its way.</Banner>}
      <Button
        label="Confirm"
        busy={busy}
        onPress={handleSubmit(({ code }) =>
          run(async () => {
            await confirmEmail(email, code)
            await onDone()
          }),
        )}
      />
      <Button
        label="Send a new code"
        variant="plain"
        disabled={busy}
        onPress={() =>
          void run(async () => {
            await resendCode(email)
            setSent(true)
          })
        }
      />
    </Screen>
  )
}
