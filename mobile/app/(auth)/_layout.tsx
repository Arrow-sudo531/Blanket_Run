import { Stack } from 'expo-router'
import { headerOptions } from '@/components/navigation/TabBar'
import { colors } from '@/theme'

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ ...headerOptions, headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="register" options={{ title: 'Create an account' }} />
      <Stack.Screen name="forgot-password" options={{ title: 'Reset your password' }} />
    </Stack>
  )
}
