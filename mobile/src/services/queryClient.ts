import NetInfo from '@react-native-community/netinfo'
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query'
import { AppState } from 'react-native'
import { ApiError } from './apiClient'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      gcTime: 30 * 60_000,
      retry: (failures, error) => failures < 2 && error instanceof ApiError && error.uncertain,
    },
  },
})

/** Loads everything again when the app comes back to the front, and when the connection returns. */
export function followDevice() {
  onlineManager.setEventListener((setOnline) =>
    // "Reachable" is null until it was checked. Only a definite no counts as offline.
    NetInfo.addEventListener((state) => setOnline(state.isConnected !== false && state.isInternetReachable !== false)),
  )
  const subscription = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'))
  return () => subscription.remove()
}
