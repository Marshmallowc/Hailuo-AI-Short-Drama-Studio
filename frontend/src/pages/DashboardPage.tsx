import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { Modal } from '../components/Modal'
import { getProjects, deleteProject } from '../api/script'
import type { ProjectSummarySchema } from '../types'

export function DashboardPage() {
  const [projects, setProjects] = useState<ProjectSummarySchema[]>([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [projectToDelete, setProjectToDelete] = useState<{id: string, title: string} | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const data = await getProjects()
        setProjects(data.projects)
      } catch (err) {
        console.error('Failed to fetch projects', err)
      } finally {
        setLoading(false)
      }
    }
    fetchProjects()
  }, [])

  const handleDeleteTrigger = (e: React.MouseEvent, projectId: string, projectTitle: string) => {
    e.stopPropagation()
    setProjectToDelete({ id: projectId, title: projectTitle })
    setIsModalOpen(true)
  }

  const confirmDelete = async () => {
    if (!projectToDelete) return
    
    try {
      await deleteProject(projectToDelete.id)
      setProjects(prev => prev.filter(p => p.id !== projectToDelete.id))
    } catch (err) {
      console.error('Failed to delete project', err)
      alert('删除失败，请稍后重试')
    }
  }

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  return (
    <Layout>
      <div className="workspace-header" style={{ marginBottom: 48 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: '32px', marginBottom: 12 }}>欢迎回来</h1>
            <p className="text-secondary">管理您的 AI 短剧创作项目</p>
          </div>
          <button 
            className="btn btn--primary" 
            onClick={() => navigate('/new')}
            style={{ padding: '12px 24px', fontSize: '16px' }}
          >
            + 新建剧作项目
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '24px' }}>
          {[1, 2, 3].map(i => (
            <div key={i} className="card skeleton-pulse" style={{ height: 200, borderRadius: 16 }} />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '80px 0', background: 'var(--color-bg-alt)', borderRadius: 24, border: '2px dashed var(--color-border-soft)' }}>
          <div style={{ fontSize: 32, marginBottom: 24, fontWeight: 700, opacity: 0.1 }}>DASHBOARD</div>
          <h2 style={{ marginBottom: 12 }}>还没有任何项目</h2>
          <p className="text-secondary mb-8">开始您的第一个 AI 短剧创作之旅吧</p>
          <button className="btn btn--primary" onClick={() => navigate('/new')}>
            立即创建
          </button>
        </div>
      ) : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '24px' }}>
          {projects.map((project) => (
            <div 
              key={project.id} 
              className="card project-card active-on-hover has-delete-action"
              onClick={() => navigate(`/outline/${project.id}`)}
              style={{ padding: '24px', cursor: 'pointer', display: 'flex', flexDirection: 'column', height: '100%', position: 'relative' }}
            >
              <button 
                className="btn-delete-premium" 
                onClick={(e) => handleDeleteTrigger(e, project.id, project.title)}
                title="删除项目"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6"/>
                </svg>
              </button>
              <div style={{ marginBottom: 16 }}>
                <div className="badge badge--success" style={{ marginBottom: 12 }}>{project.genre}</div>
                <h3 style={{ fontSize: '20px', marginBottom: 8, color: 'var(--color-brand)' }}>{project.title}</h3>
                <p className="text-sm text-secondary line-clamp-3" style={{ minHeight: '60px' }}>{project.synopsis}</p>
              </div>
              <div style={{ marginTop: 'auto', paddingTop: 16, borderTop: '1px solid var(--color-border-soft)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="text-xs text-muted">{formatDate(project.created_at)}</span>
                <span className="text-xs font-bold" style={{ color: 'var(--color-brand)' }}>打开项目 →</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onConfirm={confirmDelete}
        title="确认删除项目"
        message={`您确定要永久删除《${projectToDelete?.title}》吗？所有章节和分镜数据将被清除，此操作不可撤销。`}
        confirmLabel="永久删除"
        isDanger={true}
      />
    </Layout>
  )
}
