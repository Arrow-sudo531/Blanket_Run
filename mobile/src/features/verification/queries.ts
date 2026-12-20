import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { useAction } from '@/hooks/useAction'
import { apiClient } from '@/services/apiClient'
import type { DeliveryReceipt, VerificationCode } from '@/types/api'

/** The code as it was received. Two clocks, because one stops while the phone sleeps and the other can be changed. */
interface Pass {
  code: string
  validFor: number
  receivedTick: number
  receivedAt: number
}

/**
 * The code that the shelter scans. It only exists in memory, for as long as its screen does. A new one is made
 * when the screen opens and when the volunteer asks, and each makes the one before it useless.
 */
export function useVerificationPass(deliveryId: string, onRefused: () => void) {
  const [pass, setPass] = useState<Pass | null>(null)
  const { run, busy, error } = useAction<object, VerificationCode>(
    async () => (await apiClient.post<VerificationCode>(`/deliveries/${deliveryId}/qr-token`)).data,
    onRefused,
  )
  const renew = useCallback(async () => {
    // Asking may already have replaced the old one, even if the answer gets lost.
    setPass(null)
    const result = await run({})
    if (result) setPass({ code: result.verificationCode, validFor: result.validForSeconds, receivedTick: performance.now(), receivedAt: Date.now() })
  }, [run])
  return { pass, renew, busy, error }
}

/** Only measures the time since the code arrived, so that a wrong date on the phone changes nothing. The server decides anyway. */
export function useSecondsLeft(pass: Pass | null) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!pass) return
    const timer = setInterval(() => tick((count) => count + 1), 1000)
    return () => clearInterval(timer)
  }, [pass])
  if (!pass) return 0
  const passed = Math.max(performance.now() - pass.receivedTick, Date.now() - pass.receivedAt)
  return Math.max(0, Math.ceil(pass.validFor - passed / 1000))
}

export const useReceipt = (deliveryId: string) =>
  useQuery({
    queryKey: ['receipts', deliveryId],
    queryFn: async ({ signal }) => (await apiClient.get<DeliveryReceipt>(`/deliveries/${deliveryId}/receipt`, { signal })).data,
    // Receipts never change.
    staleTime: Infinity,
  })
