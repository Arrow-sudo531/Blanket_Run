import axios, { isAxiosError } from 'axios'
import { env } from '@/config/env'
import { secureStorage } from '@/services/secureStorage'
import type { AuthService } from './types'

/**
 * DEVELOPMENT ONLY. Signs in against the local API's test accounts, and creates more. Installed builds never
 * load this file, and the deployed API has no such endpoint.
 */
const TOKEN_KEY = 'warmmesh.localDevToken'
const TIMEOUT = 15_000

const notResponding = () => new Error(`The local API at ${env.apiUrl} is not responding. Start it and try again.`)
const unavailable = async () => {
  throw new Error('Local development accounts have no email, so this only works with Cognito.')
}

export const authService: AuthService = {
  async signIn(email, password) {
    try {
      const { data } = await axios.post<{ accessToken: string }>(
        `${env.apiUrl}/local-auth/login`,
        { email, password },
        { timeout: TIMEOUT },
      )
      await secureStorage.setItem(TOKEN_KEY, data.accessToken)
      return 'signedIn'
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 401) throw new Error('Incorrect email or password.')
      throw notResponding()
    }
  },
  async signUp(name, email, password) {
    try {
      await axios.post(`${env.apiUrl}/local-auth/signup`, { name, email, password }, { timeout: TIMEOUT })
      return 'done'
    } catch (error) {
      const message = isAxiosError<{ message?: string }>(error) && error.response?.data.message
      throw message ? new Error(message) : notResponding()
    }
  },
  completeNewPassword: unavailable,
  confirmEmail: unavailable,
  resendCode: unavailable,
  requestPasswordReset: unavailable,
  resetPassword: unavailable,
  signOut: () => secureStorage.removeItem(TOKEN_KEY),
  getAccessToken: () => secureStorage.getItem(TOKEN_KEY),
}
