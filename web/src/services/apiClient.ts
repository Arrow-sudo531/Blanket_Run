import axios, { isAxiosError } from 'axios'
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
}

export const apiClient = axios.create({ baseURL: env.apiUrl, timeout: 25_000 })

let onUnauthorized: () => void = () => {}

/** Registers what to do when the API no longer accepts the session. */
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

apiClient.interceptors.request.use(async (config) => {
  const token = await (await getAuthService()).getAccessToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

apiClient.interceptors.response.use(undefined, (error: unknown) => {
  const apiError = toApiError(error)
  if (apiError.status === 401) {
    onUnauthorized()
  }
  return Promise.reject(apiError)
})

function toApiError(error: unknown): ApiError {
  if (!isAxiosError<ApiErrorBody>(error)) {
    return new ApiError(0, 'UNKNOWN', 'Something went wrong. Please try again.')
  }
  if (!error.response) {
    return new ApiError(0, 'NETWORK', 'WarmMesh could not reach the server. Check your connection and try again.')
  }
  const { status, data } = error.response
  // API Gateway's own refusals do not use our error shape.
  return data?.error
    ? new ApiError(status, data.error.code, data.error.message, data.error.fields)
    : new ApiError(status, 'HTTP_ERROR', status === 401 ? 'Your session has expired.' : 'The server refused the request.')
}

export interface Dataset<T> {
  items: T[]
  /** True when the cap was reached and older records were left out. */
  truncated: boolean
}

const PAGE_SIZE = 200
export const MAX_ROWS = 5_000

/**
 * Follows cursors to load everything that matches, up to MAX_ROWS. Holding the whole filtered set
 * is what lets tables sort and search on any column and export exactly what they show.
 */
export async function fetchAll<T>(
  path: string,
  params: Record<string, string | undefined>,
  signal?: AbortSignal,
): Promise<Dataset<T>> {
  const items: T[] = []
  let cursor: string | null = null
  do {
    const response: { data: Page<T> } = await apiClient.get<Page<T>>(path, {
      params: { ...params, limit: PAGE_SIZE, cursor: cursor ?? undefined },
      signal,
    })
    items.push(...response.data.items)
    cursor = response.data.nextCursor
  } while (cursor && items.length < MAX_ROWS)
  return { items, truncated: cursor !== null }
}
