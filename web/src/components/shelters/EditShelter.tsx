import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { Panel } from '@/components/common/Panel'
import { QueryContent } from '@/components/common/States'
import { Versioned } from '@/components/common/Versioned'
import { shelterApi } from '@/features/shelters/api'
import { usePortal } from '@/hooks/usePortal'
import { ShelterForm } from './ShelterForm'

export function EditShelter({ shelterId }: { shelterId: string }) {
  const navigate = useNavigate()
  const portal = usePortal()
  // Not shared with other pages: an edit has to start from the current record, not from a cached one.
  const shelter = useQuery({
    queryKey: ['shelterToEdit', shelterId],
    queryFn: ({ signal }) => shelterApi.shelter(shelterId, signal),
    gcTime: 0,
    staleTime: Infinity,
  })
  const back = () => void navigate(portal.shelter(shelterId))
  if (!shelter.data) {
    return (
      <Panel>
        <QueryContent query={shelter}>{() => null}</QueryContent>
      </Panel>
    )
  }
  return (
    <Versioned record={shelter.data} load={() => shelterApi.shelter(shelterId)}>
      {(record, reload) => <ShelterForm shelter={record} contactOnly={!portal.admin} reload={reload} onSaved={back} onCancel={back} />}
    </Versioned>
  )
}
