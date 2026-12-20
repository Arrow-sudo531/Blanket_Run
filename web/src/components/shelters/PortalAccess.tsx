import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Field, FormError } from '@/components/common/Field'
import { NativeSelect } from '@/components/common/NativeSelect'
import { Panel } from '@/components/common/Panel'
import { QueryContent } from '@/components/common/States'
import { Button } from '@/components/ui/button'
import { useLinkManager, useShelterManagers } from '@/features/shelters/queries'
import type { Shelter, ShelterManager } from '@/types/api'

/** Which accounts can sign in for a shelter. Only administrators see this. */
export function PortalAccess({ shelter }: { shelter: Shelter }) {
  return (
    <Panel title="Portal access">
      <QueryContent query={useShelterManagers()} skeletons={2}>
        {(managers) => <Access shelter={shelter} managers={managers} />}
      </QueryContent>
    </Panel>
  )
}

function Access({ shelter, managers }: { shelter: Shelter; managers: ShelterManager[] }) {
  const link = useLinkManager()
  const linked = managers.filter((manager) => manager.shelterId === shelter.shelterId)
  const free = managers.filter((manager) => manager.shelterId === null)
  const [choice, setChoice] = useState<string | null>(null)
  // The account of the contact person is the likely one, until somebody chooses another.
  const suggested = free.find(({ email }) => email.toLowerCase() === shelter.managerEmail.toLowerCase())?.userId ?? ''
  const selected = choice === '' || free.some(({ userId }) => userId === choice) ? (choice ?? '') : suggested

  const save = ({ userId, name }: ShelterManager, shelterId: string) =>
    link.mutate(
      { userId, shelterId },
      {
        onSuccess: () =>
          toast.success(shelterId ? 'Account linked' : 'Access removed', {
            description: shelterId ? `${name} now manages ${shelter.name}` : `${name} no longer manages ${shelter.name}`,
          }),
      },
    )

  return (
    <div className="grid gap-3 p-4">
      {linked.length === 0 ? (
        <p>Nobody can sign in for this shelter yet. Link an account so that its manager can report and request supplies.</p>
      ) : (
        <ul className="divide-y">
          {linked.map((manager) => (
            <li key={manager.userId} className="flex items-center justify-between gap-3 py-2 first:pt-0">
              <div className="min-w-0">
                <p className="font-medium">{manager.name}</p>
                <p className="truncate text-xs text-muted-foreground">{manager.email}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={link.isPending}
                onClick={() => save(manager, '')}
                aria-label={`Remove access of ${manager.name}`}
              >
                Remove access
              </Button>
            </li>
          ))}
        </ul>
      )}
      {free.length > 0 ? (
        <form
          className="grid items-end gap-2 sm:grid-cols-[1fr_auto]"
          onSubmit={(event) => {
            event.preventDefault()
            const manager = free.find(({ userId }) => userId === selected)
            if (manager) save(manager, shelter.shelterId)
          }}
        >
          <Field label="Manager account">
            {(control) => (
              <NativeSelect {...control} value={selected} onChange={(event) => setChoice(event.target.value)}>
                <option value="">Choose an account</option>
                {free.map(({ userId, name, email }) => (
                  <option key={userId} value={userId}>
                    {name} ({email})
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Button type="submit" disabled={!selected || link.isPending}>
            {link.isPending && <Loader2 className="animate-spin" />}
            Link account
          </Button>
        </form>
      ) : (
        <p className="text-muted-foreground">There are no unlinked manager accounts in your organization. Your system operator can create one.</p>
      )}
      <FormError message={link.error?.message ?? null} />
    </div>
  )
}
