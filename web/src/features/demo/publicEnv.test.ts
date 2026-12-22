import { expect, it } from 'vitest'
import { publicEnv } from './publicEnv'

it('only includes complete credentials for the designated public demo accounts', () => {
  const vars = {
    VITE_DEMO_ORGANIZATION_ID: 'org-warmmesh-demo',
    VITE_DEMO_ADMIN_EMAIL: 'demo.admin@example.com',
    VITE_DEMO_ADMIN_PASSWORD: 'public',
    VITE_DEMO_SHELTER_EMAIL: 'someone@example.org',
    VITE_DEMO_SHELTER_PASSWORD: 'private',
    VITE_DEMO_VOLUNTEER_PASSWORD: 'missing-email',
    VITE_OTHER_PASSWORD: 'private',
  }
  const demoKeys = (org: string) =>
    [...publicEnv({ ...vars, VITE_DEMO_ORGANIZATION_ID: org })].filter((key) => key.includes('DEMO') || key.includes('PASSWORD'))
  expect(demoKeys('org-warmmesh-demo')).toEqual([
    'VITE_DEMO_ORGANIZATION_ID',
    'VITE_DEMO_ADMIN_EMAIL',
    'VITE_DEMO_ADMIN_PASSWORD',
  ])
  expect(demoKeys('other')).toEqual([])
  expect(demoKeys('')).toEqual([])
})
