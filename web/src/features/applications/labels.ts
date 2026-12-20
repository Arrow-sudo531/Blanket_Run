import type { ApplicationStatus, DocumentKind } from '@/types/api'

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  PENDING: 'Waiting for review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
}

export const DOCUMENT_LABELS: Record<DocumentKind, string> = {
  SHELTER_PHOTO: 'Photos of the shelter',
  ID_PROOF: 'Identity document',
  REGISTRATION_PROOF: 'Registration or authorization document',
}

export const MAX_PHOTOS = 6
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const DOCUMENT_TYPES = [...IMAGE_TYPES, 'application/pdf']
