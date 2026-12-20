import { MAX_ROWS } from '@/services/apiClient'
import { formatNumber } from '@/utils/format'

/** Says so when the cap on loaded records was reached, so that nobody mistakes a part for the whole. */
export function TruncatedNotice({ show }: { show: boolean | undefined }) {
  return show ? (
    <p role="status" className="border-b bg-amber-50 px-4 py-2 text-amber-950">
      Only the latest {formatNumber(MAX_ROWS)} records are loaded, and exports contain only these. Choose a shorter date range to see older
      ones.
    </p>
  ) : null
}
