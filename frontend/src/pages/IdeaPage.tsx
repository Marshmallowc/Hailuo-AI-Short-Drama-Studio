import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { generateOutline } from '../api/script'
import { useToast } from '../hooks/useToast'

import { useProject } from '../context/ProjectContext'

export function IdeaPage() {
  const navigate = useNavigate()
  const { setCurrentProjectId } = useProject()
  const { toasts, addToast, removeToast } = useToast()

  const [idea, setIdea] = useState('')
  const [numEpisodes, setNumEpisodes] = useState(1)
  const [durationMin, setDurationMin] = useState(3)
  const [loading, setLoading] = useState(false)

  const shotsEstimate = numEpisodes * Math.round((durationMin * 60) / 6)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!idea.trim()) return
    setLoading(true)
    try {
      const result = await generateOutline({
        idea: idea.trim(),
        num_episodes: numEpisodes,
        episode_duration_min: durationMin,
      })
      setCurrentProjectId(result.project_id)
      navigate(`/outline/${result.project_id}`, { state: { script: result.script } })
    } catch (err) {
      addToast(err instanceof Error ? err.message : '脚本生成失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Layout toasts={toasts} onDismissToast={removeToast}>
      <div style={{ maxWidth: 800, margin: '0 auto' }}>
        <div style={{ marginBottom: 12 }}>
          <button 
            className="btn btn--secondary btn--sm" 
            onClick={() => navigate('/')}
            style={{ marginBottom: 24, border: 'none', background: 'transparent', paddingLeft: 0, color: 'var(--color-text-muted)' }}
          >
            ← 返回项目列表
          </button>
        </div>
        <div style={{ marginBottom: 32 }}>
          <h1 style={{ fontSize: '28px', marginBottom: 8 }}>开启新剧作</h1>
          <p>只需输入一个创意灵感，海螺 AI 即可为您生成全套剧作大纲与分镜方案。</p>
        </div>

        <form onSubmit={handleSubmit} className="flex-col gap-6">
          <section className="card">
            <div className="form-group">
              <label className="form-label" htmlFor="idea-input">灵感来源 (Idea)</label>
              <textarea
                id="idea-input"
                className="textarea"
                placeholder="例如：一位 1920 年代上海的女侦探发现她失踪的妹妹卷入了一个秘密组织..."
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                required
                minLength={10}
                maxLength={1000}
                style={{ minHeight: 180, fontSize: '15px' }}
              />
              <div className="flex justify-between items-center mt-2">
                <span className="form-hint">详细描述背景、人物和冲突，有助于 AI 生成更高质量的脚本</span>
                <span className="form-hint" style={{ color: idea.length > 900 ? 'var(--color-failed)' : 'inherit' }}>
                  {idea.length}/1000
                </span>
              </div>
            </div>
          </section>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
            <section className="card">
              <div className="form-group">
                <label className="form-label" htmlFor="episodes-input">剧作集数</label>
                <input
                  id="episodes-input"
                  type="number"
                  className="input"
                  min={1}
                  max={10}
                  value={numEpisodes}
                  onChange={(e) => setNumEpisodes(Number(e.target.value))}
                />
                <span className="form-hint">建议 1–10 集，每集将包含独立剧幕</span>
              </div>
            </section>

            <section className="card">
              <div className="form-group">
                <label className="form-label" htmlFor="duration-input">单集期望时长 (分钟)</label>
                <input
                  id="duration-input"
                  type="number"
                  className="input"
                  min={1}
                  max={10}
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                />
                <span className="form-hint">影响分镜密度，1 分钟约 10 个分镜</span>
              </div>
            </section>
          </div>

          <section className="card card--raised" style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: '1px dashed var(--color-brand)' }}>
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--color-text-primary)', marginBottom: 2 }}>预估生成规模</p>
              <p className="text-sm">
                总计约 <strong style={{ color: 'var(--color-brand)' }}>{shotsEstimate} 个分镜 (Shots)</strong> — 支持多线程并行生成
              </p>
            </div>
            <button
              id="generate-script-btn"
              type="submit"
              className="btn btn--primary btn--lg"
              disabled={loading || idea.trim().length < 10}
              style={{ minWidth: 200 }}
            >
              {loading ? '正在构思脚本...' : '立即生成脚本'}
            </button>
          </section>
        </form>
      </div>
    </Layout>
  )
}
