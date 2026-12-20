export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="4 6 24 18" className={className} fill="none" aria-hidden>
      <path d="M6 10l5 12 5-10 5 10 5-12" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <g fill="currentColor">
        <circle cx="6" cy="10" r="2" />
        <circle cx="16" cy="12" r="2" />
        <circle cx="26" cy="10" r="2" />
      </g>
    </svg>
  )
}
