import { Stack } from 'expo-router'
import { headerOptions } from '@/components/navigation/TabBar'
import { ApplicationDraftProvider } from '@/features/volunteers/ApplicationDraft'
import { colors } from '@/theme'

export default function OnboardingLayout() {
  return (
    <ApplicationDraftProvider>
      <Stack screenOptions={{ ...headerOptions, headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="profile" options={{ title: 'About you' }} />
        <Stack.Screen name="vehicle" options={{ title: 'What you can carry' }} />
        <Stack.Screen name="approval" options={{ title: 'Your application' }} />
      </Stack>
    </ApplicationDraftProvider>
  )
}
