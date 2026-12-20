import { AccountPanel, SettingRow } from '@/components/common/AccountPanel'
import { Panel } from '@/components/common/Panel'
import { StatusIndicator } from '@/components/common/StatusIndicator'
import { Button } from '@/components/ui/button'
import { env } from '@/config/env'
import { useHealth } from '@/features/inventory/queries'
import { useAuth } from '@/hooks/useAuth'
import { formatNumber } from '@/utils/format'

export default function SettingsPage() {
  const { state } = useAuth()
  const health = useHealth()
  if (state.status !== 'signedIn') return null
  const { user } = state
  return (
    <div className="grid max-w-3xl gap-4">
      <AccountPanel user={user} />
      <Panel
        title="System"
        action={
          <Button variant="outline" size="sm" onClick={() => void health.refetch()} disabled={health.isFetching}>
            Check again
          </Button>
        }
      >
        <dl className="divide-y">
          <SettingRow term="API status">
            {health.isFetching ? (
              <StatusIndicator tone="neutral" label="Checking" />
            ) : health.isError ? (
              <StatusIndicator tone="critical" label="Not responding" />
            ) : (
              <StatusIndicator tone="good" label="Running" />
            )}
          </SettingRow>
          <SettingRow term="Environment">{health.data?.stage ?? 'Unknown'}</SettingRow>
          <SettingRow term="API address">
            <span className="font-mono text-xs break-all">{env.apiUrl}</span>
          </SettingRow>
          <SettingRow term="Sign-in">{env.authMode === 'local' ? 'Local development accounts' : 'Amazon Cognito'}</SettingRow>
          <SettingRow term="Low stock level">{formatNumber(env.lowStockThreshold)} or fewer available</SettingRow>
        </dl>
      </Panel>
    </div>
  )
}
