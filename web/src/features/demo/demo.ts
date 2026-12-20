/**
 * The public demonstration, set up by scripts/demo-data.ps1. Its passwords are meant to be published:
 * they open only an organization of fictional records, which the script resets.
 */
export interface DemoAccount {
  email: string
  password: string
}

export interface DemoSettings {
  organizationId: string
  admin: DemoAccount | null
  shelter: DemoAccount | null
  volunteer: DemoAccount | null
}

const account = (email: string | undefined, password: string | undefined): DemoAccount | null =>
  email && password ? { email, password } : null

/** Null unless the build was given the demonstration's organization. */
export function demoSettings(): DemoSettings | null {
  const vars = import.meta.env
  const organizationId = vars.VITE_DEMO_ORGANIZATION_ID as string | undefined
  if (!organizationId) return null
  return {
    organizationId,
    admin: account(vars.VITE_DEMO_ADMIN_EMAIL, vars.VITE_DEMO_ADMIN_PASSWORD),
    shelter: account(vars.VITE_DEMO_SHELTER_EMAIL, vars.VITE_DEMO_SHELTER_PASSWORD),
    volunteer: account(vars.VITE_DEMO_VOLUNTEER_EMAIL, vars.VITE_DEMO_VOLUNTEER_PASSWORD),
  }
}

/** What the homepage hands to the sign-in page, in the browser's history rather than the address. */
export interface DemoSignIn {
  demo?: DemoAccount
}
