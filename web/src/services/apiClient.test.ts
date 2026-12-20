import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, apiClient, fetchAll, MAX_ROWS, setUnauthorizedHandler } from './apiClient'

const respond = (handler: (config: InternalAxiosRequestConfig) => { status: number; data: unknown }) => {
  apiClient.defaults.adapter = async (config) => {
    const { status, data } = handler(config)
    const response: AxiosResponse = { status, data, statusText: '', headers: {}, config }
    if (status >= 400) throw new AxiosError('failed', undefined, config, null, response)
    return response
  }
}

describe('apiClient', () => {
  it('follows cursors to the last page', async () => {
    respond(({ params }) => ({
      status: 200,
      data: params.cursor ? { items: [3], nextCursor: null } : { items: [1, 2], nextCursor: 'next' },
    }))
    expect(await fetchAll('/x', {})).toEqual({ items: [1, 2, 3], truncated: false })
  })

  it('says so when it stops at the cap', async () => {
    respond(() => ({ status: 200, data: { items: Array(200).fill(0), nextCursor: 'more' } }))
    const result = await fetchAll('/x', {})
    expect(result.truncated).toBe(true)
    expect(result.items).toHaveLength(MAX_ROWS)
  })

  it('turns error bodies into ApiError', async () => {
    respond(() => ({ status: 400, data: { error: { code: 'VALIDATION_FAILED', message: 'No.', fields: { a: 'b' }, requestId: '1' } } }))
    await expect(apiClient.get('/x')).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED', message: 'No.', fields: { a: 'b' } })
  })

  it('ends the session when API Gateway refuses the token', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    respond(() => ({ status: 401, data: { message: 'Unauthorized' } }))
    await expect(apiClient.get('/x')).rejects.toBeInstanceOf(ApiError)
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })
})
