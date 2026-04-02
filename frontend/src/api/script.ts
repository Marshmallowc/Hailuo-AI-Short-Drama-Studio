import type { GenerateScriptResponse, GenerateEpisodeResponse, ShotSchema, ProjectSchema, ProjectListResponse, RhythmAnalysisResponse } from '../types'
import { apiClient } from './client'
import { Character } from './character'

export function getProjects(): Promise<ProjectListResponse> {
  return apiClient.get<ProjectListResponse>('/api/v1/script/')
}

export interface GenerateScriptPayload {
  idea: string
  num_episodes: number
  episode_duration_min: number
  characters?: Character[]
}

export function generateOutline(
  payload: GenerateScriptPayload
): Promise<GenerateScriptResponse> {
  return apiClient.post<GenerateScriptResponse>(
    '/api/v1/script/outline',
    payload
  )
}

export function generateEpisodeDetail(
  projectId: string,
  episodeIndex: number
): Promise<GenerateEpisodeResponse> {
  return apiClient.post<GenerateEpisodeResponse>(
    `/api/v1/script/episode/${projectId}`,
    { episode_index: episodeIndex }
  )
}

export function getProject(projectId: string): Promise<ProjectSchema> {
  return apiClient.get<ProjectSchema>(`/api/v1/script/${projectId}`)
}

export interface ProjectGenerationStatus {
  project_id: string
  episodes: Record<number, {
    is_generating: boolean
    shot_count: number
  }>
}

export function getProjectGenerationStatus(projectId: string): Promise<ProjectGenerationStatus> {
  return apiClient.get<ProjectGenerationStatus>(`/api/v1/script/status/${projectId}`)
}

/**
 * SSE Streaming version of episode generation.
 * Yields each shot as it arrives from the backend.
 */
export async function* generateEpisodeDetailStream(
  projectId: string,
  episodeIndex: number
): AsyncGenerator<ShotSchema> {
  const response = await fetch(`/api/v1/script/episode/stream/${projectId}?episode_index=${episodeIndex}`);
  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => 'Streaming failed');
    throw new Error(errText || 'Streaming failed');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data: ')) continue;
      
      const data = trimmed.slice(6);
      if (data === '[DONE]') return;
      
      try {
        const parsed = JSON.parse(data);
        if (parsed.error) throw new Error(parsed.error);
        yield parsed as ShotSchema;
      } catch (e) {
        console.warn('Failed to parse SSE line:', line, e);
      }
    }
  }
}

export function cancelEpisodeGeneration(projectId: string, episodeIndex: number): Promise<void> {
  return apiClient.delete(`/api/v1/script/episode/${projectId}/${episodeIndex}/cancel`)
}

export async function exportProjectToWord(projectId: string): Promise<void> {
  const response = await fetch(`/api/v1/script/${projectId}/export`);
  if (!response.ok) {
    throw new Error('导出失败，请重试');
  }

  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  
  // Extract filename from header if possible, else fallback
  const contentDisposition = response.headers.get('Content-Disposition');
  let filename = 'Script.docx';
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?(.+)"?/);
    if (match) filename = match[1];
  }
  
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
}
export async function deleteProject(projectId: string): Promise<void> {
  await apiClient.delete(`/api/v1/script/${projectId}`);
}

export function analyzeRhythm(
  projectId: string,
  episodeIndex: number
): Promise<RhythmAnalysisResponse> {
  return apiClient.post<RhythmAnalysisResponse>(
    `/api/v1/script/analyze/${projectId}`,
    { episode_index: episodeIndex }
  )
}
