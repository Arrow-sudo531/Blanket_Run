import { Fragment, useState, type ReactNode } from 'react'
import { toast } from 'sonner'

interface VersionedProps<T> {
  record: T
  load: () => Promise<T>
  children: (record: T, reload: () => void) => ReactNode
}

/**
 * Gives a form the record as it was when the form opened, so that a background refresh cannot slip a
 * newer version under changes the user made to the old one. Reloading starts the form again from the
 * latest record.
 */
export function Versioned<T>({ record, load, children }: VersionedProps<T>) {
  const [state, setState] = useState({ record, revision: 0 })
  const reload = () =>
    void load().then(
      (latest) => setState(({ revision }) => ({ record: latest, revision: revision + 1 })),
      (cause: unknown) => toast.error(cause instanceof Error ? cause.message : 'The latest details could not be loaded.'),
    )
  return <Fragment key={state.revision}>{children(state.record, reload)}</Fragment>
}
