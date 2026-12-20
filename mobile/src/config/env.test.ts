import { readEnv } from './env'

const cognito = { apiUrl: 'https://api.example.com/', authMode: 'cognito', cognitoUserPoolId: 'pool', cognitoClientId: 'client' }

it('accepts a deployed API with Cognito', () => {
  expect(readEnv(cognito, false).data?.apiUrl).toBe('https://api.example.com')
})

it('refuses development settings in an installed app', () => {
  expect(readEnv({ ...cognito, apiUrl: 'http://192.168.1.5:3001' }, false).success).toBe(false)
  expect(readEnv({ ...cognito, authMode: 'local' }, false).success).toBe(false)
  expect(readEnv({ ...cognito, apiUrl: 'http://10.0.2.2:3001', authMode: 'local' }, true).success).toBe(true)
})

it('says what is missing', () => {
  const missing = readEnv({ ...cognito, apiUrl: undefined, cognitoClientId: '' }, false)
  expect(missing.error?.issues[0].message).toContain('EXPO_PUBLIC_API_URL')
  expect(readEnv({ ...cognito, cognitoClientId: '' }, false).error?.issues[0].message).toContain('EXPO_PUBLIC_COGNITO_CLIENT_ID')
})
