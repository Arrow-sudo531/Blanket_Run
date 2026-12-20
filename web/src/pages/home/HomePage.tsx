import { ClipboardCheck, ClipboardList, HandHeart, PackagePlus, QrCode, Scale, Truck, type LucideIcon } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router'
import { cn } from 'cn'
import { BrandMark } from '@/components/common/BrandMark'
import { Button } from '@/components/ui/button'
import heroLarge from '@/assets/home/hero-932.webp'
import heroSmall from '@/assets/home/hero-640.webp'
import { demoSettings } from '@/features/demo/demo'
import { DemoSection } from './DemoSection'
import { HERO_PHOTO } from './heroPhoto'

const SECTIONS = [
  { label: 'Our mission', href: '#mission' },
  { label: 'How it works', href: '#how-it-works' },
]

interface Point {
  icon: LucideIcon
  title: string
  text: string
}

const PRINCIPLES: Point[] = [
  {
    icon: HandHeart,
    title: 'Compassion',
    text: 'People come first. Shelters say what they need, and update it as their situation changes.',
  },
  {
    icon: Scale,
    title: 'Fairness',
    text: 'Every request shows its quantity, urgency and deadline, so that supplies can be shared by need.',
  },
  {
    icon: ClipboardCheck,
    title: 'Accountability',
    text: 'Donations, deliveries and corrections stay on record, from the collection centre to the shelter.',
  },
]

const STEPS: Point[] = [
  {
    icon: PackagePlus,
    title: 'Collect donations',
    text: 'Donations are recorded at the collection centre that receives them, with the item, its condition and the quantity.',
  },
  {
    icon: ClipboardList,
    title: 'Identify shelter needs',
    text: 'Approved shelters report how many people they house, and request the supplies they are short of.',
  },
  {
    icon: Truck,
    title: 'Coordinate deliveries',
    text: 'Coordinators turn requests into delivery orders. Volunteers claim them in the Android app, which reserves the stock.',
  },
  {
    icon: QrCode,
    title: 'Verify receipt',
    text: 'The shelter scans the volunteer’s one-time QR code and confirms what arrived. Only then is a delivery complete.',
  },
]

const PAGE = 'mx-auto w-full max-w-6xl px-5 sm:px-8'
const LINK = 'rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring'
const BUTTON = 'rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background'

/** The public front page. It shows nothing from the records, and works without signing in. */
export default function HomePage() {
  const demo = demoSettings()
  useEffect(() => {
    document.title = 'WarmMesh | Coordinated winter relief'
    // The page loads after the browser has looked for the section in the address.
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView()
    // The sign-in pages keep whatever title they find.
    return () => {
      document.title = 'WarmMesh'
    }
  }, [])

  return (
    <div className="quiet-utility min-h-dvh bg-background text-base text-foreground">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-10 focus:rounded-lg focus:border focus:bg-card focus:px-4 focus:py-2"
      >
        Skip to content
      </a>

      <header className="border-b">
        <div className={cn(PAGE, 'flex flex-wrap items-center gap-x-8 gap-y-3 py-4')}>
          <Brand />
          <nav aria-label="Main" className="order-last flex w-full gap-6 text-sm sm:order-none sm:ml-auto sm:w-auto">
            <SectionLinks demo={demo !== null} />
          </nav>
          <SignIn className="ml-auto sm:ml-0" />
        </div>
      </header>

      <main id="content" tabIndex={-1} className="outline-none">
        <section className={cn(PAGE, 'grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-2 lg:gap-16 lg:py-24')}>
          <div>
            <h1 className="text-4xl leading-[1.12] font-semibold tracking-tight text-balance lg:text-5xl">Bringing warmth where it&apos;s needed most.</h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground">
              WarmMesh connects collection centres, shelters and volunteers to coordinate winter relief, distribute essential supplies fairly and ensure every
              delivery reaches its intended destination.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <SignIn size="lg" />
              <Button asChild variant="outline" size="lg" className={cn(BUTTON, 'shadow-none')}>
                <a href="#how-it-works">How it works</a>
              </Button>
            </div>
          </div>
          <figure>
            <img
              src={heroLarge}
              srcSet={`${heroSmall} 640w, ${heroLarge} 932w`}
              sizes="(min-width: 1152px) 512px, (min-width: 1024px) 45vw, 100vw"
              width={932}
              height={699}
              alt={HERO_PHOTO.alt}
              fetchPriority="high"
              className="aspect-4/3 w-full rounded-lg border object-cover"
            />
            <figcaption className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
              {HERO_PHOTO.caption} Photo:{' '}
              <a href={HERO_PHOTO.source} className={cn(LINK, 'underline')}>
                {HERO_PHOTO.credit}
              </a>
              ,{' '}
              <a href={HERO_PHOTO.licenseUrl} className={cn(LINK, 'underline')}>
                {HERO_PHOTO.license}
              </a>
              , cropped.
            </figcaption>
          </figure>
        </section>

        <Section id="mission" title="Warmth is a necessity, not a privilege." className="bg-card">
          <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
            When the cold sets in, goodwill alone is not enough. Supplies have to be counted, needs have to be known, and someone has to make the journey.
            WarmMesh keeps that work in one shared record, to make winter relief coordinated, equitable and accountable.
          </p>
          <ul className="mt-12 grid gap-8 md:grid-cols-3 md:gap-10">
            {PRINCIPLES.map((principle) => (
              <PointItem key={principle.title} point={principle} />
            ))}
          </ul>
        </Section>

        <Section id="how-it-works" title="How it works">
          <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">Four steps take supplies from a donor to the people who need them.</p>
          <ol className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <PointItem key={step.title} point={step} number={index + 1} />
            ))}
          </ol>
        </Section>

        {demo && <DemoSection settings={demo} page={PAGE} />}
      </main>

      <footer className="border-t bg-card">
        <div className={cn(PAGE, 'flex flex-wrap items-center justify-between gap-x-8 gap-y-5 py-8')}>
          <Brand />
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
            <SectionLinks demo={demo !== null} />
            <Link to="/login" className={LINK}>
              Sign in
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}

const Brand = () => (
  <span className="flex items-center gap-2.5">
    <BrandMark className="w-7 text-primary" />
    <span className="text-lg font-semibold">WarmMesh</span>
  </span>
)

const SectionLinks = ({ demo }: { demo: boolean }) =>
  [...SECTIONS, ...(demo ? [{ label: 'Try the demo', href: '#demo' }] : [])].map(({ label, href }) => (
    <a key={href} href={href} className={LINK}>
      {label}
    </a>
  ))

/** People who are already signed in go straight on to their portal from there. */
const SignIn = ({ size, className }: { size?: 'lg'; className?: string }) => (
  <Button asChild size={size} className={cn(BUTTON, className)}>
    <Link to="/login">Sign in</Link>
  </Button>
)

function Section({ id, title, className, children }: { id: string; title: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn('border-t', className)}>
      <div className={cn(PAGE, 'py-16 lg:py-24')}>
        <h2 id={`${id}-title`} className="mb-4 text-3xl leading-tight font-semibold tracking-tight text-balance">
          {title}
        </h2>
        {children}
      </div>
    </section>
  )
}

function PointItem({ point: { icon: Icon, title, text }, number }: { point: Point; number?: number }) {
  return (
    <li className="border-t pt-5">
      <div className="flex items-center justify-between">
        <Icon className="size-6 text-primary" strokeWidth={1.5} aria-hidden />
        {number && (
          <span className="text-sm text-muted-foreground tabular-nums" aria-hidden>
            {number}
          </span>
        )}
      </div>
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
    </li>
  )
}
