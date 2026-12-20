import type { ReactNode } from 'react'
import { ROLE_LABELS } from '@/components/layout/Topbar'
import type { Me } from '@/types/api'
import { Panel } from './Panel'

export function AccountPanel({ user }: { user: Me }) {
  return (
    <Panel title="Your account">
      <dl className="divide-y">
        <SettingRow term="Name">{user.name}</SettingRow>
        <SettingRow term="Email">{user.email}</SettingRow>
        <SettingRow term="Role">{ROLE_LABELS[user.role]}</SettingRow>
        <SettingRow term="Organization ID">
          <span className="font-mono text-xs">{user.organizationId}</span>
        </SettingRow>
        {user.shelterId && (
          <SettingRow term="Shelter ID">
            <span className="font-mono text-xs">{user.shelterId}</span>
          </SettingRow>
        )}
      </dl>
      <p className="border-t px-4 py-3 text-muted-foreground">Accounts and roles are set up by your system operator.</p>
    </Panel>
  )
}

export function SettingRow({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 px-4 py-2.5 sm:grid-cols-[12rem_1fr]">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  )
}
