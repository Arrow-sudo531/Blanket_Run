import { Detail, DetailList } from '@/components/common/Detail'
import { Panel } from '@/components/common/Panel'
import { DOCUMENT_LABELS } from '@/features/applications/labels'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { SHELTER_TYPE_LABELS } from '@/features/shelters/labels'
import type { DocumentKind, ShelterApplication } from '@/types/api'
import { formatNumber } from '@/utils/format'
import { Preview } from './DocumentUpload'

/** What was submitted, for the administrator and for the applicant. */
export function SubmittedShelter({ application: { shelter } }: { application: ShelterApplication }) {
  return (
    <Panel title="Shelter">
      <DetailList className="p-4">
        <Detail term="Name">{shelter.name}</Detail>
        <Detail term="Type">{SHELTER_TYPE_LABELS[shelter.shelterType]}</Detail>
        <Detail term="Managed by">{shelter.organizationName || 'Not given'}</Detail>
        <Detail term="Description">{shelter.description || 'None'}</Detail>
        <Detail term="Address">
          {shelter.address}, {shelter.city}, {shelter.state} {shelter.postalCode}
        </Detail>
        <Detail term="Manager">{shelter.managerName}</Detail>
        <Detail term="Contact">{shelter.contactNumber}</Detail>
        <Detail term="Email">{shelter.managerEmail}</Detail>
        <Detail term="Delivery hours">
          {shelter.deliveryHours.open} to {shelter.deliveryHours.close}
        </Detail>
        <Detail term="Occupants">
          {formatNumber(shelter.currentOccupancy)} of {formatNumber(shelter.capacity)}
        </Detail>
        <Detail term="Supplies">
          {shelter.stock?.length
            ? shelter.stock.map(({ itemType, usableQuantity }) => `${formatNumber(usableQuantity)} ${ITEM_LABELS[itemType].toLowerCase()}`).join(', ')
            : 'Not given'}
        </Detail>
      </DetailList>
    </Panel>
  )
}

export function SubmittedDocuments({ application }: { application: ShelterApplication }) {
  return (
    <Panel title="Documents">
      <div className="grid gap-4 p-4">
        {(Object.keys(DOCUMENT_LABELS) as DocumentKind[]).map((kind) => {
          const files = application.documents.filter((document) => document.kind === kind)
          return (
            <div key={kind}>
              <p className="mb-2 font-medium">{DOCUMENT_LABELS[kind]}</p>
              {files.length === 0 && <p className="text-muted-foreground">Not provided</p>}
              <ul className="flex flex-wrap gap-2">
                {files.map((document, index) => (
                  <li key={document.documentId}>
                    <Preview document={document} label={`${DOCUMENT_LABELS[kind]} ${index + 1}`} />
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
    </Panel>
  )
}
