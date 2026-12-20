import { Link, useSearchParams } from 'react-router'
import { Panel } from '@/components/common/Panel'
import { EmptyState, QueryContent } from '@/components/common/States'
import { OrderForm } from '@/components/dispatch/OrderForm'
import { Button } from '@/components/ui/button'
import { useCentres, useStock } from '@/features/inventory/queries'
import { isActive } from '@/features/shelters/labels'
import { useRequests, useShelters } from '@/features/shelters/queries'

/** Loads what an order can be made from, and says what is missing when there is nothing to choose. */
export default function NewOrderPage() {
  const [params] = useSearchParams()
  const centres = useCentres()
  const stock = useStock()
  const shelters = useShelters()
  const requests = useRequests()
  const queries = [centres, stock, shelters, requests]
  const loading = queries.find(({ data }) => data === undefined)
  if (loading || !centres.data || !stock.data || !shelters.data || !requests.data) {
    return (
      <Panel>
        <QueryContent query={{ data: undefined, error: loading?.error ?? null, refetch: () => void loading?.refetch() }}>{() => null}</QueryContent>
      </Panel>
    )
  }
  const name = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)
  const needed = requests.data.items.filter((r) => isActive(r) && r.shelterStatus === 'ACTIVE' && r.openQuantity > 0)
  const wanting = shelters.data.filter((s) => s.status === 'ACTIVE' && needed.some((r) => r.shelterId === s.shelterId)).sort(name)
  const active = centres.data.filter(({ status }) => status === 'ACTIVE').sort(name)
  if (active.length === 0 || wanting.length === 0) {
    const centre = active.length === 0
    return (
      <Panel>
        <EmptyState title={centre ? 'No active collection centres' : 'No outstanding supply requests'}>
          <p>{centre ? 'An order needs a collection centre to pick up from.' : 'An order is always for the supply request of an active shelter.'}</p>
          <Button asChild variant="outline" className="mt-3">
            <Link to={centre ? '/admin/inventory/centres' : '/admin/shelters/requests'}>{centre ? 'Go to collection centres' : 'Go to supply requests'}</Link>
          </Button>
        </EmptyState>
      </Panel>
    )
  }
  return <OrderForm centres={active} stock={stock.data} shelters={wanting} requests={needed} requestId={params.get('request') ?? undefined} />
}
