import { AppText } from '@/components/common/AppText'
import { useOnline } from '@/hooks/useOnline'
import { colors } from '@/theme'
import { formatDateTime } from '@/utils/format'

export function LastSync({ at, failed = false }: { at: number; failed?: boolean }) {
  const online = useOnline()
  if (!at) return null
  return (
    <AppText variant="small" color={colors.muted} style={{ textAlign: 'center' }}>
      {`${online && !failed ? 'Last checked with the server' : 'Not up to date. Loaded'} ${formatDateTime(new Date(at).toISOString())}`}
    </AppText>
  )
}
