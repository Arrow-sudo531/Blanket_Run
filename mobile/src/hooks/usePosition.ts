import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as Location from 'expo-location'
import { useState } from 'react'
import type { Position } from '@/utils/geo'

export type PositionState =
  | { status: 'off' | 'blocked' | 'failed'; position: null }
  | { status: 'on'; position: Position }

const KEY = ['position'] as const
const MAX_WAIT = 12_000

async function read(): Promise<PositionState> {
  const permission = await Location.getForegroundPermissionsAsync()
  if (!permission.granted) return { status: permission.canAskAgain ? 'off' : 'blocked', position: null }
  try {
    const recent = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 })
    const found =
      recent ??
      (await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), MAX_WAIT)),
      ]))
    if (!found) return { status: 'failed', position: null }
    return { status: 'on', position: { latitude: found.coords.latitude, longitude: found.coords.longitude } }
  } catch {
    // Location services are off.
    return { status: 'failed', position: null }
  }
}

/**
 * The phone's position, while the app is open and only if the volunteer allowed it. It stays on the phone
 * unless they add it to a problem report. Android is asked for permission only by `request`.
 */
export function usePosition() {
  const queryClient = useQueryClient()
  const [asking, setAsking] = useState(false)
  const { data } = useQuery({ queryKey: KEY, queryFn: read, staleTime: 2 * 60_000, networkMode: 'always' })

  async function request(): Promise<PositionState> {
    setAsking(true)
    try {
      await Location.requestForegroundPermissionsAsync()
      const state = await read()
      queryClient.setQueryData(KEY, state)
      return state
    } finally {
      setAsking(false)
    }
  }

  return { status: data?.status ?? 'off', position: data?.position ?? null, request, asking }
}
