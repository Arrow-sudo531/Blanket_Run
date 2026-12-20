import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'

export interface Sent {
  method: string
  path: string
  body: unknown
  key: string | undefined
  token: string | undefined
}

type Answer = { status: number; data: unknown } | 'lost'
type Handler = (sent: Sent) => Answer | Promise<Answer>

export const ok = (data: unknown) => ({ status: 200, data })
export const page = (items: unknown[]) => ok({ items, nextCursor: null })
export const refusal = (status: number, code: string, message = code) => ({
  status,
  data: { error: { code, message, fields: {}, requestId: 'test' } },
})

/**
 * Answers the app's requests in these tests only. Whether the real server behaves this way is covered by the
 * backend's own tests and by the checks against the local API.
 */
export class TestServer {
  readonly sent: Sent[] = []
  private handlers = new Map<string, Handler>()

  on(route: string, answer: Answer | Handler) {
    this.handlers.set(route, typeof answer === 'function' ? answer : () => answer)
    return this
  }

  to(route: string) {
    return this.sent.filter((request) => `${request.method} ${request.path}` === route)
  }

  adapter = async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
    const sent: Sent = {
      method: (config.method ?? 'get').toUpperCase(),
      path: (config.url ?? '').replace('http://api.test', ''),
      body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
      key: config.headers['Idempotency-Key'] as string | undefined,
      token: config.headers.Authorization as string | undefined,
    }
    this.sent.push(sent)
    const handler = this.handlers.get(`${sent.method} ${sent.path}`)
    if (!handler) throw new Error(`Unexpected request: ${sent.method} ${sent.path}`)
    const answer = await handler(sent)
    if (answer === 'lost') throw new AxiosError('Network Error', 'ERR_NETWORK', config)
    const response = { ...answer, statusText: '', headers: {}, config } as AxiosResponse
    if (answer.status >= 400) throw new AxiosError('Refused', 'ERR_BAD_REQUEST', config, null, response)
    return response
  }
}

export function useServer(client: { defaults: typeof axios.defaults }) {
  const server = new TestServer()
  client.defaults.adapter = server.adapter
  return server
}
