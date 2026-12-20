import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Delivery } from '@/types/api'

/**
 * What the app can show without a connection: who is signed in, and their open deliveries, because those
 * hold the addresses and numbers needed on the way. Signing out removes it.
 */
export interface OfflineData {
  userId: string
  name: string
  deliveries: Delivery[]
  /** When the deliveries were last loaded; 0 if never. */
  syncedAt: number
}

const KEY = 'warmmesh.offline'

export async function readOffline(): Promise<OfflineData | null> {
  try {
    const stored = await AsyncStorage.getItem(KEY)
    return stored ? (JSON.parse(stored) as OfflineData) : null
  } catch {
    return null
  }
}

export async function writeOffline(data: OfflineData) {
  await AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => {})
}

export const clearOffline = () => AsyncStorage.removeItem(KEY).catch(() => {})
