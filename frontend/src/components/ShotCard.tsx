import type { VideoTask, ShotSchema } from '../types'
import { Badge } from './Badge'
import { getVideoDownloadUrl } from '../api/video'

interface ShotCardProps {
  task: VideoTask
  shot?: ShotSchema
}

export function ShotCard({ task, shot }: ShotCardProps) {
  return (
    <div className="shot-card card shadow-sm hover-up" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 16, border: '1px solid var(--color-border-soft)', background: 'var(--color-bg-card)', borderRadius: '12px', transition: 'all 0.3s ease' }}>
      <div className="flex items-center justify-between" style={{ borderBottom: '1px dashed var(--color-border)', paddingBottom: 12 }}>
        <div className="flex flex-col">
          <span className="text-[10px] uppercase tracking-wider font-bold text-muted mb-0.5">
            Cinematic Blueprint
          </span>
          <span className="text-sm font-black" style={{ color: 'var(--color-brand)' }}>
            EP {task.episode_index + 1} · SHOT {task.shot_index + 1}
          </span>
        </div>
        <Badge status={task.status} />
      </div>

      <div className="shot-details flex flex-col gap-4" style={{ flex: 1 }}>
        {shot?.first_frame && (
          <div className="frame-desc">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-1.5 py-0.5 text-[9px] font-bold bg-brand text-white rounded">START</span>
              <span className="text-[11px] font-semibold text-secondary">首帧描述</span>
            </div>
            <p className="text-sm leading-relaxed text-secondary italic">
              “{shot.first_frame}”
            </p>
          </div>
        )}

        {shot?.last_frame && (
          <div className="frame-desc">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-1.5 py-0.5 text-[9px] font-bold bg-dark text-white rounded">END</span>
              <span className="text-[11px] font-semibold text-secondary">尾帧描述</span>
            </div>
            <p className="text-sm leading-relaxed text-secondary italic">
              “{shot.last_frame}”
            </p>
          </div>
        )}

        {shot?.camera_meta && (
          <div className="tech-meta p-2 rounded bg-muted-light mt-2" style={{ borderLeft: '3px solid var(--color-brand)' }}>
             <div className="text-[10px] font-bold text-muted uppercase mb-1">Camera Spec</div>
             <div className="text-xs font-medium text-secondary">{shot.camera_meta}</div>
          </div>
        )}
        
        {shot?.env_meta && (
          <div className="tech-meta p-2 rounded bg-muted-light" style={{ borderLeft: '3px solid #6366f1' }}>
             <div className="text-[10px] font-bold text-muted uppercase mb-1">Environment / Light</div>
             <div className="text-xs font-medium text-secondary">{shot.env_meta}</div>
          </div>
        )}
      </div>

      <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--color-border-soft)' }}>
        {task.status === 'success' && task.file_id ? (
          <a
            href={getVideoDownloadUrl(task.file_id)}
            className="btn btn--primary"
            style={{ width: '100%', padding: '8px 12px', fontSize: '13px', fontWeight: 600 }}
            download
          >
            下载产出视频
          </a>
        ) : task.status === 'failed' ? (
          <div className="btn btn--secondary" style={{ width: '100%', cursor: 'default', opacity: 1, color: 'var(--color-failed)', borderColor: 'var(--color-failed)', background: '#fff5f5' }}>
            生成异常
          </div>
        ) : (
          <div className="btn btn--secondary" style={{ width: '100%', cursor: 'wait', background: '#f8fafc' }}>
            {task.status === 'processing' ? '正在高清渲染中...' : '排队等待云端算力...'}
          </div>
        )}
      </div>
    </div>
  )
}
