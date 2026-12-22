// Only these settings are meant to be readable in the browser bundle.
const publicKeys = [
  'VITE_API_URL',
  'VITE_AUTH_MODE',
  'VITE_COGNITO_USER_POOL_ID',
  'VITE_COGNITO_CLIENT_ID',
  'VITE_LOW_STOCK_THRESHOLD',
  'VITE_MAP_TILE_URL',
]

export function publicEnv(vars: Record<string, string | undefined>) {
  const allowed = new Set(publicKeys)
  if (vars.VITE_DEMO_ORGANIZATION_ID === 'org-warmmesh-demo') {
    for (const role of ['admin', 'shelter', 'volunteer']) {
      const prefix = 'VITE_DEMO_' + role.toUpperCase()
      const email = prefix + '_EMAIL'
      const password = prefix + '_PASSWORD'
      if (vars[email] === 'demo.' + role + '@example.com' && vars[password]?.trim()) {
        allowed.add('VITE_DEMO_ORGANIZATION_ID')
        allowed.add(email)
        allowed.add(password)
      }
    }
  }
  return allowed
}
