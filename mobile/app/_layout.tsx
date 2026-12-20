import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { headerOptions } from '@/components/navigation/TabBar'
import { ProblemScreen } from '@/components/navigation/ProblemScreen'
import { envProblem } from '@/config/env'
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider'
import { useStoreForOffline } from '@/features/deliveries/queries'
import { useNotifications } from '@/features/notifications/useNotifications'
import { followDevice, queryClient } from '@/services/queryClient'
import { colors } from '@/theme'

void SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  const [loaded, failed] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold })
  useEffect(() => followDevice(), [])
  if (!loaded && !failed) return null
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      {envProblem ? (
        <ProblemScreen title="This app is not set up" message={envProblem} />
      ) : (
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <Navigation />
          </AuthProvider>
        </QueryClientProvider>
      )}
    </SafeAreaProvider>
  )
}

/** Only the screens that fit who is signed in exist. The others lead to `index`, which knows where to go. */
function Navigation() {
  const { state, reload, signOut } = useAuth()
  useNotifications()
  useEffect(() => {
    if (state.status !== 'loading') SplashScreen.hide()
  }, [state.status])
  const unverified = state.status === 'volunteer' && !state.verified
  useEffect(
    // Whoever was let in with stored data is checked as soon as there is a connection.
    () => (unverified ? onlineManager.subscribe((online) => online && void reload()) : undefined),
    [unverified, reload],
  )

  if (state.status === 'loading') return null
  if (state.status === 'error') {
    return <ProblemScreen title="Not connected" message={state.message} retry={reload} signOut={signOut} />
  }
  if (state.status === 'denied') {
    return <ProblemScreen title="This account cannot be used here" message={state.message} signOut={signOut} />
  }
  return (
    <>
      {state.status === 'volunteer' && <OfflineCopy />}
      <Stack screenOptions={{ ...headerOptions, headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Protected guard={state.status === 'signedOut'}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={state.status === 'applicant' || state.status === 'paused'}>
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={state.status === 'volunteer'}>
          <Stack.Screen name="(tabs)" options={{ title: 'Home', headerShown: false }} />
          <Stack.Screen name="alerts" options={{ title: 'Alerts' }} />
          <Stack.Screen name="edit-profile" options={{ title: 'Contact details' }} />
          <Stack.Screen name="delivery/[deliveryId]" options={{ title: 'Delivery' }} />
          <Stack.Screen name="delivery/pickup/[deliveryId]" options={{ title: 'Collect supplies' }} />
          <Stack.Screen name="delivery/active/[deliveryId]" options={{ title: 'In transit' }} />
          <Stack.Screen name="delivery/cancel/[deliveryId]" options={{ title: 'Cancel delivery' }} />
          <Stack.Screen name="delivery/disruption/[deliveryId]" options={{ title: 'Report a problem' }} />
          <Stack.Screen name="delivery/verification/[deliveryId]" options={{ title: 'Awaiting verification' }} />
          <Stack.Screen name="delivery/qr/[deliveryId]" options={{ title: 'Delivery QR' }} />
          <Stack.Screen name="delivery/receipt/[deliveryId]" options={{ title: 'Receipt' }} />
          <Stack.Screen name="reallocation/[planId]" options={{ title: 'New destination' }} />
        </Stack.Protected>
      </Stack>
    </>
  )
}

function OfflineCopy() {
  useStoreForOffline()
  return null
}
