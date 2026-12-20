import { env } from '@/config/env'
import type { AuthService } from './types'

let service: Promise<AuthService> | null = null

/** Loads only the one in use. Installed builds leave local sign-in out, see `readEnv` too. */
export function getAuthService(): Promise<AuthService> {
  service ??=
    __DEV__ && env.authMode === 'local'
      ? import('./local').then((module) => module.authService)
      : import('./cognito').then((module) => module.authService)
  return service
}
