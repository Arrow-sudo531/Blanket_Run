import { createContext, use, useState, type ReactNode } from 'react'

/** The contact details, while the applicant is on the next page. */
interface Draft {
  contactNumber: string
  serviceArea: string
}

const Context = createContext<[Draft | null, (draft: Draft) => void] | null>(null)

export function ApplicationDraftProvider({ children }: { children: ReactNode }) {
  return <Context value={useState<Draft | null>(null)}>{children}</Context>
}

export function useApplicationDraft() {
  const value = use(Context)
  if (!value) throw new Error('useApplicationDraft must be used inside ApplicationDraftProvider')
  return value
}
