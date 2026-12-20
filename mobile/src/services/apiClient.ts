import axios, { isAxiosError, type InternalAxiosRequestConfig } from 'axios'
import { env } from '@/config/env'
import { getAuthService } from '@/services/auth'
import type { ApiErrorBody, Page } from '@/types/api'

/** Every failed request becomes one of these, with a message that can be shown as it is. */
export class ApiError extends Error {
  constructor(
    /** 0 when no response arrived, so the outcome is unknown. */
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message)
    this.name = 'ApiError'
  }

  /** The server may or may not have done it. */
  get uncertain() {
    return this.status === 0 || this.status >= 500
  }
}

export const apiClient = axios.create({ baseURL: env.apiUrl, timeout: 25_000 })

let onUnauthorized: () => void = () => {}

/** Registers what to do when the API no longer accepts the session. */
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

type Config = InternalAxiosRequestConfig & { renewed?: boolean }

apiClient.interceptors.request.use(async (config: Config) => {
  if (!config.renewed) {
    const token = await (await getAuthService()).getAccessToken()
    if (token) config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

apiClient.interceptors.response.use(undefined, async (error: unknown) => {
  const config = isAxiosError(error) ? (error.config as Config | undefined) : undefined
  if (isAxiosError(error) && error.response?.status === 401 && config && !config.renewed) {
    // The token may have just expired. The refused request did nothing, so it can be sent again.
    const token = await (await getAuthService()).getAccessToken(true).catch(() => null)
    if (token && config.headers.Authorization !== `Bearer ${token}`) {
      config.renewed = true
      config.headers.Authorization = `Bearer ${token}`
      return apiClient.request(config)
    }
  }
  const apiError = toApiError(error)
  if (apiError.status === 401) onUnauthorized()
  throw apiError
})

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (!isAxiosError<ApiErrorBody>(error) || !error.response) {
    return new ApiError(0, 'NETWORK', 'WarmMesh could not reach the server. Check your connection and try again.')
  }
  const { status, data } = error.response
  // API Gateway's own refusals do not use our error shape.
  return data?.error
    ? new ApiError(status, data.error.code, data.error.message, data.error.fields)
    : new ApiError(status, 'HTTP_ERROR', status === 401 ? 'Your session has expired.' : 'The server refused the request.')
}

const PAGE_SIZE = 200
const MAX_ROWS = 2_000

/** Follows cursors until everything is loaded. A page can be short, or even empty, and not be the last. */
export async function fetchAll<T>(path: string, signal?: AbortSignal): Promise<T[]> {
  const items: T[] = []
  let cursor: string | null = null
  do {
    const response: { data: Page<T> } = await apiClient.get<Page<T>>(path, {
      params: { limit: PAGE_SIZE, cursor: cursor ?? undefined },
      signal,
    })
    items.push(...response.data.items)
    cursor = response.data.nextCursor
  } while (cursor && items.length < MAX_ROWS)
  return items
}

/** A step that changes something. The key lets the server recognize a repeated attempt. */
export async function sendStep<T>(path: string, body: object, key: string): Promise<T> {
  return (await apiClient.post<T>(path, body, { headers: { 'Idempotency-Key': key } })).data
}
