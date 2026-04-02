import { useEffect, useState, useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { ShotCard } from '../components/ShotCard'
import { Badge } from '../components/Badge'
import { getProjectStatus } from '../api/video'
import type { VideoTask, ProjectSchema, ShotSchema } from '../types'

import { useProject } from '../context/ProjectContext'

export function GalleryPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const { setCurrentProjectId } = useProject()
  const navigate = useNavigate()
  const [project, setProject] = useState<ProjectSchema | null>(null)
  const [tasks, setTasks] = useState<VideoTask[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (projectId) {
      setCurrentProjectId(projectId);
    }
  }, [projectId, setCurrentProjectId]);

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
        console.error('Gallery hydration failed', err)
        setLoading(false)
      }
    }
    
    hydrate()
  }, [projectId])

  const successTasks = tasks.filter((t) => t.status === 'success')

  // Build a shot lookup map from the project
  const shotMap = useMemo(() => {
    const map: Record<string, ShotSchema> = {}
    if (project) {
      for (const ep of project.episodes) {
        for (const shot of ep.shots) {
          const key = `${ep.episode_index}-${shot.shot_index}`
          map[key] = shot
        }
      }
    }
    return map
  }, [project])

  const handleDownloadAll = () => {
    // Standard browser batch download logic
    successTasks.forEach((task, idx) => {
      setTimeout(() => {
        const link = document.createElement('a');
        link.href = `/api/v1/video/download/${task.file_id}`;
        link.download = `Shot_${task.episode_index + 1}_${task.shot_index + 1}.mp4`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }, idx * 500); // 0.5s stagger to avoid browser block
    });
  }

  return (
    <Layout>
      <div className="workspace-header" style={{ marginBottom: 32 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
              <Badge status="success" label="库房 / Gallery" />
              <span className="text-sm text-muted">{project?.title}</span>
            </div>
            <h1 style={{ fontSize: '28px', marginBottom: 8 }}>成品剧集预览</h1>
            <p className="text-secondary">
              本剧作已成功渲染 <strong style={{ color: 'var(--color-brand)' }}>{successTasks.length}</strong> 个高清片段。
            </p>
          </div>
          <div className="flex gap-4">
             <button 
              className="btn btn--secondary" 
              onClick={() => {
                setCurrentProjectId(null);
                navigate('/');
              }}
            >
              创建新剧
            </button>
            <button 
              className="btn btn--primary" 
              style={{ minWidth: 160 }}
              onClick={handleDownloadAll}
              disabled={successTasks.length === 0}
            >
              一键分包下载 ({successTasks.length})
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid-shots">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 200 }} />
          ))}
        </div>
      ) : successTasks.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '80px 40px', background: '#fcfcfd' }}>
          <div style={{ fontSize: 32, marginBottom: 24, fontWeight: 700, opacity: 0.1 }}>EMPTY</div>
          <h2 style={{ marginBottom: 12 }}>暂无已完成的视频片段</h2>
          <p className="text-secondary" style={{ maxWidth: 400, margin: '0 auto 32px' }}>
            视频生成可能还在进行中，或者出现了一些小插曲。请返回进度页面查看详细状态。
          </p>
          <button
            className="btn btn--primary btn--lg"
            onClick={() => navigate(`/progress/${projectId}`)}
            style={{ minWidth: 200 }}
          >
            查看生成任务状态
          </button>
        </div>
      ) : (
        <div className="flex-col gap-8">
          <div className="grid-shots">
            {successTasks.map((task) => (
              <ShotCard 
                key={task.task_id} 
                task={task} 
                shot={shotMap[`${task.episode_index}-${task.shot_index}`]}
              />
            ))}
          </div>

          <section className="card" style={{ marginTop: 24, border: '1px solid var(--color-brand)', background: 'linear-gradient(to right, #ffffff, #f0f7ff)' }}>
            <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
              <div style={{ width: 64, height: 64, background: 'var(--color-brand)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', fontWeight: 700, color: 'white' }}>
                DONE
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ marginBottom: 6 }}>制作指南</h3>
                <p className="text-sm text-secondary" style={{ lineHeight: 1.6 }}>
                  恭喜，您的短剧素材已就绪！<br />
                  下载所有 <strong>{successTasks.length}</strong> 个视频片段后，您可以将其导入 <strong>剪映 (CapCut)</strong>。按照脚本顺序排列，添加配音和 BGM 即可完成分发。
                </p>
              </div>
              <div>
                 <button className="btn btn--secondary">下载导出指南</button>
              </div>
            </div>
          </section>
        </div>
      )}
    </Layout>
  )
}
