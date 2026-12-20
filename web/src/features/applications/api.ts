import axios from 'axios'
import { apiClient, ApiError, fetchAll } from '@/services/apiClient'
import type { Applicant, DecideApplication, ShelterApplication, SubmitApplication } from '@/types/api'

const path = (id: string, part = '') => `/shelter-applications/${encodeURIComponent(id)}${part}`

export const applicationApi = {
  mine: async (signal?: AbortSignal) => (await apiClient.get<Applicant>('/application', { signal })).data,
  submit: async (body: SubmitApplication) => (await apiClient.post<ShelterApplication>('/application', body)).data,
  /** Sends the file straight to storage, without the access token. Returns its ID. */
  upload: async (file: File, signal?: AbortSignal) => {
    const { data } = await apiClient.post<{ documentId: string; uploadUrl: string }>(
      '/application/documents',
      { contentType: file.type, size: file.size },
      { signal },
    )
    try {
      await axios.put(data.uploadUrl, file, { headers: { 'Content-Type': file.type }, signal })
    } catch {
      throw new ApiError(0, 'UPLOAD_FAILED', 'The file could not be uploaded. Check your connection and try again.')
    }
    return data.documentId
  },
  list: async (signal?: AbortSignal) => (await fetchAll<ShelterApplication>('/shelter-applications', {}, signal)).items,
  application: async (id: string, signal?: AbortSignal) => (await apiClient.get<ShelterApplication>(path(id), { signal })).data,
  decide: async (id: string, body: DecideApplication) => (await apiClient.post<ShelterApplication>(path(id, '/decision'), body)).data,
}
