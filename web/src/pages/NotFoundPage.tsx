import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="text-center">
        <h1 className="text-lg font-semibold">Page not found</h1>
        <p className="mt-2 text-muted-foreground">The address may be mistyped, or the page may have moved.</p>
        <Button asChild className="mt-5">
          <Link to="/portal">Go to the dashboard</Link>
        </Button>
      </div>
    </main>
  )
}
