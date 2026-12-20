import { Building2, ShieldCheck, Smartphone, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import type { DemoAccount, DemoSettings, DemoSignIn } from '@/features/demo/demo'

interface Role {
  key: 'admin' | 'shelter' | 'volunteer'
  icon: LucideIcon
  title: string
  text: string
  tryThis: string[]
}

const ROLES: Role[] = [
  {
    key: 'admin',
    icon: ShieldCheck,
    title: 'Administrator',
    text: 'Runs the collection centres, reviews shelters and volunteers, and dispatches deliveries.',
    tryThis: [
      'Review the waiting application under Shelter Requests, Applications',
      'Approve the waiting volunteer under Dispatch Management, Volunteers',
      'Record a donation, and see the stock change under Donation Inventory',
      'Turn an open supply request into a delivery order',
      'Confirm the pickup of the claimed delivery',
      'Resolve the reported shortfall under QR Verification, Discrepancies',
    ],
  },
  {
    key: 'shelter',
    icon: Building2,
    title: 'Shelter manager',
    text: 'Manages one shelter: its occupancy, its supplies and what it needs.',
    tryThis: [
      'Send a new supply request, or change an open one',
      'Update the occupancy or the supplies on site',
      'Read the receipt of a verified delivery',
      'Verify the delivery that is on its way, with the code from the volunteer app',
    ],
  },
  {
    key: 'volunteer',
    icon: Smartphone,
    title: 'Volunteer',
    text: 'Uses the WarmMesh Volunteer app for Android, which the team shows during the presentation.',
    tryThis: [
      'Mark the delivery on its way as arrived',
      'Show its one-time QR code to the shelter manager',
      'Claim an open delivery once that one is verified',
    ],
  },
]

const LINK = 'rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring'

/** Ready-made accounts of the demonstration organization, for judges and visitors. */
export function DemoSection({ settings, page }: { settings: DemoSettings; page: string }) {
  const roles = ROLES.flatMap((role) => {
    const account = settings[role.key]
    return account ? [{ role, account }] : []
  })
  if (roles.length === 0) return null
  return (
    <section id="demo" aria-labelledby="demo-title" className="border-t bg-card">
      <div className={cn(page, 'py-16 lg:py-24')}>
        <h2 id="demo-title" className="mb-4 text-3xl leading-tight font-semibold tracking-tight text-balance">
          Try the demo
        </h2>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Sign in to a demonstration organization and try every step yourself. Its centres, shelters, volunteers and deliveries are fictional, and it
          is reset regularly.
        </p>
        <ul className="mt-12 grid gap-8 md:grid-cols-3 md:gap-10">
          {roles.map(({ role, account }) => (
            <DemoRole key={role.key} role={role} account={account} />
          ))}
        </ul>
        <p className="mt-10 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Everyone who tries the demo shares these accounts, so you may see changes made by others. To switch to another role, log out first. Shelters
          that sign up now join the demonstration too.
        </p>
      </div>
    </section>
  )
}

function DemoRole({ role: { key, icon: Icon, title, text, tryThis }, account }: { role: Role; account: DemoAccount }) {
  const state: DemoSignIn = { demo: account }
  return (
    <li className="flex flex-col border-t pt-5">
      <Icon className="size-6 text-primary" strokeWidth={1.5} aria-hidden />
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-lg border bg-background px-4 py-3 text-sm">
        <dt className="text-muted-foreground">Email</dt>
        <dd className="font-mono break-all select-all">{account.email}</dd>
        <dt className="text-muted-foreground">Password</dt>
        <dd className="font-mono break-all select-all">{account.password}</dd>
      </dl>
      <h4 className="mt-5 text-sm font-medium">Things to try</h4>
      <ul className="mt-2 mb-6 grid list-disc gap-1.5 pl-5 text-sm leading-relaxed text-muted-foreground marker:text-border">
        {tryThis.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {key !== 'volunteer' && (
        <Button
          asChild
          variant="outline"
          className="mt-auto self-start rounded-lg shadow-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Link to="/login" state={state} aria-label={`Open the ${title.toLowerCase()} demo`}>
            Open the {title.toLowerCase()} demo
          </Link>
        </Button>
      )}
      {key === 'volunteer' && (
        <p className="mt-auto text-sm text-muted-foreground">
          The app is not published.{' '}
          <a href="#how-it-works" className={cn(LINK, 'underline')}>
            How deliveries are verified
          </a>
        </p>
      )}
    </li>
  )
}
