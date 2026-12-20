import axios, { isAxiosError } from 'axios'
import { env } from '@/config/env'
import type { AuthService } from './types'

/**
 * DEVELOPMENT ONLY. Signs in against the local API's test accounts, and creates more. Production builds drop this file,
 * and the deployed API has no such endpoint.
 */
const TOKEN_KEY = 'warmmesh.localDevToken'

export const authService: AuthService = {
  async signIn(email, password) {
    try {
      const { data } = await axios.post<{ accessToken: string }>(`${env.apiUrl}/local-auth/login`, { email, password })
      sessionStorage.setItem(TOKEN_KEY, data.accessToken)
      return 'signedIn'
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 401) {
        throw new Error('Incorrect email or password.')
      }
      throw new Error(`The local API at ${env.apiUrl} is not responding. Start it and try again.`)
    }
  },
  async completeNewPassword() {
    throw new Error('Not used by local sign-in.')
  },
  async signUp(name, email, password) {
    try {
      await axios.post(`${env.apiUrl}/local-auth/signup`, { name, email, password })
      return 'done'
    } catch (error) {
      throw new Error(
        (isAxiosError<{ message?: string }>(error) && error.response?.data.message) ||
          `The local API at ${env.apiUrl} is not responding. Start it and try again.`,
      )
    }
  },
  async confirmEmail() {
    throw new Error('Not used by local sign-in.')
  },
  async resendCode() {
    throw new Error('Not used by local sign-in.')
  },
  async signOut() {
    sessionStorage.removeItem(TOKEN_KEY)
  },
  async getAccessToken() {
    return sessionStorage.getItem(TOKEN_KEY)
  },
}
