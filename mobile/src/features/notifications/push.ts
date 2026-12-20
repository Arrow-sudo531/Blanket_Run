import AsyncStorage from '@react-native-async-storage/async-storage'
import Constants, { ExecutionEnvironment } from 'expo-constants'
import { isDevice } from 'expo-device'
import { Platform } from 'react-native'
import { apiClient } from '@/services/apiClient'
import { secureStorage } from '@/services/secureStorage'
import { colors } from '@/theme'

const TOKEN_KEY = 'warmmesh.pushToken'
const OFF_KEY = 'warmmesh.notificationsOff'
export const CHANNEL = 'deliveries'

export type PushStatus =
  /** Expo Go, an emulator without Google services, or a build without an Expo project or Firebase file. */
  | 'unsupported'
  | 'off'
  | 'blocked'
  | 'on'

/** Expo Go cannot receive remote notifications on Android, and fails as soon as the library is loaded. */
const supported = Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient

export const loadNotifications = async () => (supported ? await import('expo-notifications') : null)

const projectId = (): string | undefined => Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId

export async function pushStatus(): Promise<PushStatus> {
  const notifications = await loadNotifications()
  if (!notifications || !isDevice || !projectId()) return 'unsupported'
  const permission = await notifications.getPermissionsAsync()
  if (!permission.granted) return permission.canAskAgain ? 'off' : 'blocked'
  return (await AsyncStorage.getItem(OFF_KEY)) ? 'off' : 'on'
}

/**
 * Tells the server where to send notifications, if the volunteer allowed them.
 *
 * @param ask whether the volunteer just turned them on, so that Android may be asked
 */
export async function registerDevice(ask: boolean): Promise<PushStatus> {
  const notifications = await loadNotifications()
  if (!notifications) return 'unsupported'
  if (ask) {
    await AsyncStorage.removeItem(OFF_KEY)
    await notifications.requestPermissionsAsync()
  }
  const status = await pushStatus()
  if (status !== 'on') return status
  await notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Deliveries',
    importance: notifications.AndroidImportance.HIGH,
    lightColor: colors.primary,
  })
  const { data: token } = await notifications.getExpoPushTokenAsync({ projectId: projectId() })
  await apiClient.post('/devices', { token })
  await secureStorage.setItem(TOKEN_KEY, token)
  return 'on'
}

/** Best effort: the server also forgets a token once another account uses the phone, or the app is gone. */
export async function unregisterDevice() {
  try {
    const token = await secureStorage.getItem(TOKEN_KEY)
    if (!token) return
    await secureStorage.removeItem(TOKEN_KEY)
    await apiClient.post('/devices/remove', { token }, { timeout: 5_000 })
  } catch {
    // Signing out must work without a connection.
  }
}

export async function turnOffNotifications(): Promise<PushStatus> {
  await AsyncStorage.setItem(OFF_KEY, 'true')
  await unregisterDevice()
  return pushStatus()
}

/** Where a notification leads. Anything unexpected in it is ignored. */
export function targetOf(data: unknown) {
  const { type, deliveryId, planId } = (data ?? {}) as Record<string, unknown>
  const id = (value: unknown) => (typeof value === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(value) ? value : null)
  if (type === 'DELIVERY' && id(deliveryId)) {
    return { pathname: '/delivery/[deliveryId]', params: { deliveryId: id(deliveryId)! } } as const
  }
  if (type === 'REALLOCATION' && id(planId)) {
    return { pathname: '/reallocation/[planId]', params: { planId: id(planId)! } } as const
  }
  return null
}
