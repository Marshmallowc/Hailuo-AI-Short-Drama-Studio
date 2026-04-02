import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { ShotCard } from '../components/ShotCard'
import { Badge } from '../components/Badge'
import { getProjectStatus } from '../api/video'
import { useWebSocket } from '../hooks/useWebSocket'
import type { ProjectSchema, VideoTask, WsShotUpdate, ShotSchema } from '../types'

import { useProject } from '../context/ProjectContext'

export function ProgressPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const { setCurrentProjectId } = useProject()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (projectId) {
      setCurrentProjectId(projectId);
    }
  }, [projectId, setCurrentProjectId]);

  const [project, setProject] = useState<ProjectSchema | null>(location.state?.script || null)
  const [tasks, setTasks] = useState<VideoTask[]>([])
  const [loading, setLoading] = useState(true)

  // Initial load
  useEffect(() => {
    const hydrate = async () => {
        if (!projectId) return
        try {
            const { getProject } = await import('../api/script')
            const [pData, sData] = await Promise.all([
                getProject(projectId),
                getProjectStatus(projectId)
            ])
            setProject(pData)
            setTasks(sData.tasks)
            setLoading(false)
        } catch (err) {
            console.error('Hydration failed', err)
            setLoading(false)
        }
    }
    
    hydrate()
  }, [projectId])

  // WebSocket handler
  const handleWsUpdate = useCallback((event: WsShotUpdate) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.task_id === event.task_id
          ? { ...t, status: event.status, file_id: event.file_id }
          : t
      )
    )
  }, [])

  const { connected } = useWebSocket({
    projectId: projectId ?? '',
    onUpdate: handleWsUpdate,
  })

  const total = tasks.length
  const done = tasks.filter((t) => t.status === 'success' || t.status === 'failed').length
  const success = tasks.filter((t) => t.status === 'success').length
  const pct = total > 0 ? Math.round((done / total) * 100) : 0

  // Build a shot lookup map from the project
  const shotMap: Record<string, ShotSchema> = {}
  if (project) {
    for (const ep of project.episodes) {
      for (const shot of ep.shots) {
        const key = `${ep.episode_index}-${shot.shot_index}`
        shotMap[key] = shot
      }
    }
  }

  const targetShots = project ? Math.round((project.episode_duration_min * 60) / 6) : 30

  if (loading) {
    return (
      <Layout>
        <div className="workspace-header" style={{ marginBottom: 32 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div className="badge badge--success" style={{ marginBottom: 12 }}>Studio 影厂</div>
              <h1 style={{ fontSize: '28px', marginBottom: 8 }}>正在加载分镜...</h1>
            </div>
          </div>
        </div>
        <div className="grid-shots">
          {Array.from({ length: targetShots }).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 160 }} />
          ))}
        </div>
      </Layout>
    )
  }

  return (
    <Layout>
      <div className="workspace-header" style={{ marginBottom: 40 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
          <div>
             <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
              <Badge status="processing" label="工坊中 / In Studio" />
              <span className="text-sm text-muted">{project?.title}</span>
            </div>
            <h1 style={{ fontSize: '28px', marginBottom: 8 }}>正在渲染剧作视频...</h1>
            <p className="text-secondary">我们正在为您处理高清分镜视频，请稍候。您可以随时离开，进度将在线保存。</p>
          </div>
          <div className="card" style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 10, background: connected ? '#e8ffea' : '#f2f3f5', border: 'none' }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: connected ? 'var(--color-success)' : 'var(--color-pending)',
              }}
            />
            <span className="text-xs font-medium" style={{ color: connected ? 'var(--color-success)' : 'var(--color-text-muted)' }}>
              {connected ? '实时连接中' : '连接重试中...'}
            </span>
          </div>
        </div>

        <div className="card shadow-md" style={{ background: 'var(--color-bg-alt)', padding: '24px', border: '1px solid var(--color-border-soft)' }}>
          <div className="flex justify-between items-end mb-4">
            <div>
              <span className="text-3xl font-bold" style={{ color: 'var(--color-brand)' }}>{pct}%</span>
              <span className="text-sm text-muted ml-2">总进度 ({success}/{total})</span>
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              <button className="btn btn--secondary btn--sm" onClick={() => navigate(`/outline/${projectId}`)}>返回剧作</button>
              <button className="btn btn--primary btn--sm" onClick={() => navigate(`/gallery/${projectId}`)} disabled={success < total}>前往库房</button>
            </div>
          </div>
          <div className="progress-bar" style={{ height: '12px', background: 'var(--color-border-soft)' }}>
            <div className="progress-bar__fill" style={{ width: `${pct}%`, boxShadow: '0 0 10px var(--color-brand-glow)' }} />
          </div>
          
          <div className="flex gap-6 mt-6">
            <div className="flex items-center gap-2">
              <Badge status="success" label={`${success} 成功`} />
            </div>
            {tasks.filter(t => t.status === 'failed').length > 0 && (
              <div className="flex items-center gap-2">
                <Badge status="failed" label={`${tasks.filter(t => t.status === 'failed').length} 失败`} />
              </div>
            )}
            <div className="flex items-center gap-2">
              <Badge status="processing" label={`${tasks.filter(t => t.status === 'processing').length} 生成中`} />
            </div>
          </div>
        </div>
      </div>

      <div className="section-label" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 16 }}>
        渲染列表 ({total})
      </div>

      <div className="grid-shots">
        {tasks.map((task) => (
          <ShotCard
            key={task.task_id}
            task={task}
            shot={shotMap[`${task.episode_index}-${task.shot_index}`]}
          />
        ))}
      </div>

      {done === total && total > 0 && (
        <div className="sticky-footer" style={{ marginTop: 48, display: 'flex', justifyContent: 'center', background: 'var(--color-brand-glow)', border: '1px solid var(--color-brand)', padding: '24px', borderRadius: '12px' }}>
          <div style={{ textAlign: 'center' }}>
            <p className="font-semibold" style={{ marginBottom: 12, color: 'var(--color-brand)' }}>所有分镜已成功生成！</p>
            <button className="btn btn--primary" onClick={() => navigate(`/gallery/${projectId}`)}>
              前往库房查看作品
            </button>
          </div>
        </div>
      )}
    </Layout>
  )
}
