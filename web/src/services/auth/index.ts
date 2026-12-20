import { env } from '@/config/env'
import type { AuthService } from './types'

let service: Promise<AuthService> | undefined

/** Loads the configured provider once. The DEV check lets the bundler remove the local one. */
export function getAuthService(): Promise<AuthService> {
  service ??=
    import.meta.env.DEV && env.authMode === 'local'
      ? import('./local').then((module) => module.authService)
      : import('./cognito').then((module) => module.authService)
  return service
}
