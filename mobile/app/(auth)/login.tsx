import { useRouter } from 'expo-router'
import { useIsFocused } from 'expo-router/react-navigation'
import { StatusBar } from 'expo-status-bar'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText } from '@/components/common/AppText'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { Logo } from '@/components/common/Logo'
import { Screen } from '@/components/common/Screen'
import { TextField } from '@/components/forms/TextField'
import { KnitBand } from '@/components/knit/KnitBand'
import { env } from '@/config/env'
import { useAuth } from '@/features/auth/AuthProvider'
import { useAuthStep } from '@/features/auth/useAuthStep'
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen'
import { useZodForm } from '@/hooks/useZodForm'
import { newPasswordSchema, signInSchema } from '@/schemas'
import { colors, space } from '@/theme'

export default function LoginScreen() {
  const insets = useSafeAreaInsets()
  const focused = useIsFocused()
  const typing = useKeyboardOpen()
  const [firstSignIn, setFirstSignIn] = useState(false)
  return (
    <Screen
      top={
        <View style={styles.top}>
          {focused && <StatusBar style="light" />}
          <View style={[styles.title, { paddingTop: insets.top + space.lg }]}>
            <Logo size={32} />
            <AppText variant="display" color={colors.onSlate}>
              Volunteer sign in
            </AppText>
          </View>
          {/* The form needs the room while the keyboard is open. */}
          {!typing && <KnitBand />}
        </View>
      }
    >
      {firstSignIn ? <NewPassword /> : <SignIn onNewPassword={() => setFirstSignIn(true)} />}
    </Screen>
  )
}

function SignIn({ onNewPassword }: { onNewPassword: () => void }) {
  const { signIn } = useAuth()
  const router = useRouter()
  const { run, busy, error } = useAuthStep()
  const { control, handleSubmit, setFocus } = useZodForm(signInSchema, { email: '', password: '' })
  const submit = handleSubmit(({ email, password }) =>
    run(async () => {
      const result = await signIn(email, password)
      if (result === 'newPasswordRequired') onNewPassword()
      if (result === 'confirmEmail') router.push({ pathname: '/register', params: { confirm: email } })
    }),
  )
  return (
    <>
      {env.authMode === 'local' && <Banner tone="info">Development build. It signs in with the local API&apos;s test accounts.</Banner>}
      <TextField
        control={control}
        name="email"
        label="Email"
        inputMode="email"
        autoCapitalize="none"
        autoComplete="email"
        returnKeyType="next"
        onSubmitEditing={() => setFocus('password')}
      />
      <TextField
        control={control}
        name="password"
        label="Password"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        onSubmitEditing={() => void submit()}
      />
      {error && <Banner tone="critical">{error}</Banner>}
      <Button label="Sign in" busy={busy} onPress={() => void submit()} />
      <Button label="Forgot password" variant="plain" onPress={() => router.push('/forgot-password')} />
      <View style={styles.new}>
        <AppText color={colors.muted}>New volunteer?</AppText>
        <Button label="Create an account" variant="secondary" onPress={() => router.push('/register')} />
      </View>
    </>
  )
}

/** For an account that was created by an operator, who does not know the final password. */
function NewPassword() {
  const { completeNewPassword } = useAuth()
  const { run, busy, error } = useAuthStep()
  const { control, handleSubmit } = useZodForm(newPasswordSchema, { password: '', confirm: '' })
  return (
    <>
      <AppText>This is your first sign-in. Choose your own password to continue.</AppText>
      <TextField control={control} name="password" label="New password" hint="At least 12 characters, with a capital letter and a number." secureTextEntry autoCapitalize="none" autoComplete="new-password" />
      <TextField control={control} name="confirm" label="Repeat the password" secureTextEntry autoCapitalize="none" autoComplete="new-password" />
      {error && <Banner tone="critical">{error}</Banner>}
      <Button label="Save and continue" busy={busy} onPress={handleSubmit(({ password }) => run(() => completeNewPassword(password)))} />
    </>
  )
}

const styles = StyleSheet.create({
  top: { backgroundColor: colors.slate },
  title: { paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.lg },
  new: { marginTop: space.lg, gap: space.sm },
})
