import { z } from 'zod'

const schema = z
  .object({
    VITE_API_URL: z.url(),
    VITE_AUTH_MODE: z.enum(['cognito', 'local']).default('cognito'),
    VITE_COGNITO_USER_POOL_ID: z.string().default(''),
    VITE_COGNITO_CLIENT_ID: z.string().default(''),
    VITE_LOW_STOCK_THRESHOLD: z.coerce.number().int().min(0).default(25),
    VITE_MAP_TILE_URL: z.string().default('https://tile.openstreetmap.org/{z}/{x}/{y}.png'),
  })
  .superRefine((value, context) => {
    if (value.VITE_AUTH_MODE === 'cognito' && !(value.VITE_COGNITO_USER_POOL_ID && value.VITE_COGNITO_CLIENT_ID)) {
      context.addIssue({
        code: 'custom',
        message: 'VITE_COGNITO_USER_POOL_ID and VITE_COGNITO_CLIENT_ID are required when VITE_AUTH_MODE is cognito',
      })
    }
    if (value.VITE_AUTH_MODE === 'local' && import.meta.env.PROD) {
      context.addIssue({ code: 'custom', message: 'VITE_AUTH_MODE=local is not allowed in a production build' })
    }
  })

const result = schema.safeParse(import.meta.env)
if (!result.success) {
  const message = `WarmMesh is not configured. See web/.env.example.\n${z.prettifyError(result.error)}`
  document.body.innerText = message
  throw new Error(message)
}

export const env = {
  apiUrl: result.data.VITE_API_URL.replace(/\/$/, ''),
  authMode: result.data.VITE_AUTH_MODE,
  cognitoUserPoolId: result.data.VITE_COGNITO_USER_POOL_ID,
  cognitoClientId: result.data.VITE_COGNITO_CLIENT_ID,
  lowStockThreshold: result.data.VITE_LOW_STOCK_THRESHOLD,
  mapTileUrl: result.data.VITE_MAP_TILE_URL,
}
