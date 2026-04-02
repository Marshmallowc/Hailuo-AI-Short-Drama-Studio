import type { ProjectStatusResponse, SubmitShotsResponse } from '../types'
import { apiClient } from './client'

export function submitShots(
  projectId: string,
  shotIds?: string[]
): Promise<SubmitShotsResponse> {
  return apiClient.post<SubmitShotsResponse>(
    `/api/v1/video/submit/${projectId}`,
    { shot_ids: shotIds }
  )
}

export function getProjectStatus(
  projectId: string
): Promise<ProjectStatusResponse> {
  return apiClient.get<ProjectStatusResponse>(
    `/api/v1/video/status/${projectId}`
  )
}

export function getVideoDownloadUrl(fileId: string): string {
  return `/api/v1/video/download/${fileId}`
}
