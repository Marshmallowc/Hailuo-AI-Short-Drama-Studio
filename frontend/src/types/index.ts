// Shared TypeScript types mirroring backend Pydantic schemas

export type VideoTaskStatus = 'pending' | 'processing' | 'success' | 'failed'
export type VideoResolution = '768P' | '1080P'
export type VideoDuration = 6 | 10

export interface ShotSchema {
  id?: string
  shot_index: number
  prompt: string
  first_frame?: string
  last_frame?: string
  camera_meta?: string
  env_meta?: string
  camera_instruction?: string
  duration: VideoDuration
  resolution: VideoResolution
  action_beats?: string
}

export interface EpisodeSchema {
  episode_index: number
  title: string
  synopsis: string
  shots: ShotSchema[]
}

export interface CharacterSchema {
  id?: string
  name: string
  role: 'protagonist' | 'supporting'
  description?: string
  image_url?: string
  body_type?: string
  personality?: string
}

export interface ProjectSchema {
  title: string
  genre: string
  synopsis: string
  episode_duration_min: number
  episodes: EpisodeSchema[]
  characters: CharacterSchema[]
}

export interface ProjectSummarySchema {
  id: string
  title: string
  genre: string
  synopsis: string
  created_at: string
}

export interface ProjectListResponse {
  projects: ProjectSummarySchema[]
}

export interface GenerateScriptResponse {
  project_id: string
  script: ProjectSchema
}

export interface GenerateEpisodeRequest {
  episode_index: number
}

export interface GenerateEpisodeResponse {
  shots: ShotSchema[]
}

export interface SubmitShotsResponse {
  project_id: string
  submitted: number
  task_ids: string[]
}

export interface VideoTask {
  task_id: string
  shot_id: string
  project_id: string
  episode_index: number
  shot_index: number
  status: VideoTaskStatus
  file_id?: string
  created_at: string
  updated_at: string
}

export interface ProjectStatusResponse {
  project_id: string
  total: number
  pending: number
  processing: number
  success: number
  failed: number
  tasks: VideoTask[]
}

// WebSocket event types
export type WsEventType = 'shot_status_update' | 'project_complete' | 'error'

export interface WsShotUpdate {
  event: WsEventType
  project_id: string
  shot_id: string
  task_id: string
  episode_index: number
  shot_index: number
  status: VideoTaskStatus
  file_id?: string
}

export interface RhythmHighlight {
  shot_index: number
  type: 'hook' | 'conflict' | 'reversal'
  description: string
}

export interface RhythmRisk {
  shot_index: number
  risk_level: 'high' | 'medium'
  reason: string
  fix_suggestion: string
}

export interface RhythmAnalysisSchema {
  score: number
  summary: string
  highlights: RhythmHighlight[]
  risks: RhythmRisk[]
}

export interface RhythmAnalysisResponse {
  project_id: string
  episode_index: number
  analysis: RhythmAnalysisSchema
}
