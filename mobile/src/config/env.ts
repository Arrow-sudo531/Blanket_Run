import { z } from 'zod'

const raw = {
  // Expo puts these in the app while building it, which only works when they are written out like this.
  apiUrl: process.env.EXPO_PUBLIC_API_URL,
  authMode: process.env.EXPO_PUBLIC_AUTH_MODE || 'cognito',
  cognitoUserPoolId: process.env.EXPO_PUBLIC_COGNITO_USER_POOL_ID ?? '',
  cognitoClientId: process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID ?? '',
}

export function readEnv(values: typeof raw, development: boolean) {
  return z
    .object({
      apiUrl: z
        .url('EXPO_PUBLIC_API_URL is missing or not an address.')
        .refine((url) => development || url.startsWith('https://'), 'EXPO_PUBLIC_API_URL must start with https:// in an installed app.')
        .transform((url) => url.replace(/\/+$/, '')),
      authMode: z
        .enum(['cognito', 'local'], 'EXPO_PUBLIC_AUTH_MODE must be cognito or local.')
        .refine((mode) => development || mode === 'cognito', 'Local sign-in only works in development.'),
      cognitoUserPoolId: z.string(),
      cognitoClientId: z.string(),
    })
    .refine((v) => v.authMode === 'local' || (v.cognitoUserPoolId && v.cognitoClientId), {
      message: 'EXPO_PUBLIC_COGNITO_USER_POOL_ID and EXPO_PUBLIC_COGNITO_CLIENT_ID are missing.',
    })
    .safeParse(values)
}

const parsed = readEnv(raw, __DEV__)

/** Null when everything is set. */
export const envProblem = parsed.success ? null : parsed.error.issues.map((issue) => issue.message).join('\n')

export const env = parsed.success
  ? parsed.data
  : { apiUrl: 'https://invalid.invalid', authMode: 'cognito' as const, cognitoUserPoolId: '', cognitoClientId: '' }
