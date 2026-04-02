import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { useToast } from '../hooks/useToast'
import { ProjectSchema } from '../types'
import { Badge } from '../components/Badge'
import { CharacterManager } from '../components/CharacterManager'
import { getProjectCharacters, updateCharacter, createCharacter, deleteCharacter, Character } from '../api/character'

import { useProject } from '../context/ProjectContext'

export default function OutlinePage() {
  const { projectId } = useParams<{ projectId: string }>()
  const { setCurrentProjectId } = useProject()
  const navigate = useNavigate()
  const location = useLocation()
  const { toasts, addToast, removeToast } = useToast()

  const [project, setProject] = useState<ProjectSchema | null>(location.state?.script || null)
  const [loadingMap, setLoadingMap] = useState<Record<number, boolean>>({})
  const [expandedEpisodes, setExpandedEpisodes] = useState<Record<number, boolean>>({})
  const [syncing, setSyncing] = useState(!location.state?.script)
  const [characters, setCharacters] = useState<Character[]>(location.state?.script?.characters || [])

  // Sync-lock for parallel generation prevent
  const activeGens = useRef<Set<number>>(new Set())

  // Sync with global project context
  useEffect(() => {
    if (projectId) {
      setCurrentProjectId(projectId);
    }
  }, [projectId, setCurrentProjectId]);

  useEffect(() => {
    const syncProject = async () => {
      if (!projectId) return;
      setSyncing(true)
      try {
        const { getProject, getProjectGenerationStatus } = await import('../api/script');
        const [pData, sData] = await Promise.all([
          getProject(projectId),
          getProjectGenerationStatus(projectId).catch(() => null)
        ]);
        
        setProject(pData);
        
        // Auto-resume active streams
        if (sData) {
          Object.entries(sData.episodes).forEach(([idx, status]: [string, any]) => {
            if (status.is_generating) {
              handleGenerateEpisode(Number(idx), false, pData);
            }
          });
        }
      } catch (err: any) {
        console.error('Sync failed:', err);
        if (err.message.includes('404') || err.message.includes('not found')) {
            addToast('该剧本大纲已过期或不存在，请重新开始', 'error')
            navigate('/')
        }
      } finally {
        setSyncing(false)
      }
    };

    const fetchCharacters = async () => {
      if (!projectId) return
      try {
        const chars = await getProjectCharacters(projectId)
        setCharacters(chars)
      } catch (err) {
        console.error('Failed to fetch characters:', err)
      }
    }
    
    if (projectId) {
      syncProject();
      fetchCharacters();
    }
    else if (!project) {
        setSyncing(false)
        addToast('未找到剧本大纲，请重新开始', 'error')
        navigate('/')
    }
  }, [projectId]);

  const toggleExpand = (idx: number) => {
    setExpandedEpisodes(prev => {
        const isCurrentlyExpanded = prev[idx]
        // Accordion behavior: close all others when opening one
        if (!isCurrentlyExpanded) {
            return { [idx]: true }
        }
        return { ...prev, [idx]: false }
    })
  }

  const handleGenerateEpisode = async (index: number, isManual: boolean = false, projectOverride?: ProjectSchema) => {
    const activeProject = projectOverride || project;
    if (!projectId || !activeProject) return
    
    // SYNC LOCK: Immediately block any parallel execution for this index
    if (activeGens.current.has(index)) return
    activeGens.current.add(index)
    
    setLoadingMap(prev => ({ ...prev, [index]: true }))
    setExpandedEpisodes(prev => ({ ...prev, [index]: true })) // Auto expand on start
    
    if (isManual) {
      setProject((prev: ProjectSchema | null) => {
          if (!prev) return null
          const newEpisodes = [...prev.episodes]
          newEpisodes[index].shots = []
          return { ...prev, episodes: newEpisodes }
      })
    }
    
    try {
      const { generateEpisodeDetailStream } = await import('../api/script')
      const stream = generateEpisodeDetailStream(projectId, index)
      
      for await (const shot of stream) {
        setProject((prev: ProjectSchema | null) => {
            if (!prev) return null
            const newEpisodes = [...prev.episodes]
            // Only add if not already present (to be safe)
            if (!newEpisodes[index].shots.some(s => s.shot_index === shot.shot_index)) {
                newEpisodes[index].shots = [...newEpisodes[index].shots, shot].sort((a, b: any) => a.shot_index - b.shot_index)
            }
            return { ...prev, episodes: newEpisodes }
        })
      }
      
      addToast(`第 ${index + 1} 集生成成功`, 'success')
    } catch (err) {
      // If it fails because of manual cancel or disconnect, we don't necessarily want to treat it as a hard error toast
      console.error(`Generation error for episode ${index}:`, err);
    } finally {
      // RELEASE LOCK: Allow future generations
      activeGens.current.delete(index)
      setLoadingMap((prev: Record<number, boolean>) => ({ ...prev, [index]: false }))
    }
  }

  const handleCancelEpisode = async (index: number) => {
    if (!projectId) return
    try {
      const { cancelEpisodeGeneration } = await import('../api/script')
      await cancelEpisodeGeneration(projectId, index)
      setLoadingMap(prev => ({ ...prev, [index]: false }))
      addToast(`第 ${index + 1} 集生成已中断`, 'info')
    } catch (err) {
      addToast('中断失败', 'error')
    }
  }

  const handleGenerateAll = async () => {
    if (!project) return
    for (let i = 0; i < project.episodes.length; i++) {
        if (project.episodes[i].shots.length === 0) {
            await handleGenerateEpisode(i)
        }
    }
  }

  const allDone = project?.episodes.every((ep: any) => ep.shots.length > 0)

  if (syncing) {
    return (
      <Layout>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '60vh', gap: 16 }}>
          <div className="loader-sq" style={{ width: 40, height: 40 }} />
          <p className="text-secondary">正在同步剧作数据...</p>
        </div>
      </Layout>
    )
  }

  if (!project) {
    return (
      <Layout>
        <div style={{ textAlign: 'center', paddingTop: 80 }}>
          <div style={{ fontSize: 32, marginBottom: 24, fontWeight: 700, opacity: 0.1 }}>PROJECT</div>
          <h2>未找到相关剧作。</h2>
          <p className="text-secondary mt-2">可能是网络延迟或数据已被移除，请尝试刷新或返回首页。</p>
          <button className="btn btn--primary mt-6" onClick={() => navigate('/')}>
            回到创作中心
          </button>
        </div>
      </Layout>
    )
  }

  const targetShots = project ? Math.round((project.episode_duration_min * 60) / 6) : 30

  return (
    <Layout toasts={toasts} onDismissToast={removeToast}>
      <div className="workspace-header" style={{ marginBottom: 32 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ flex: 1, paddingRight: 40 }}>
            <h1 style={{ marginBottom: 12, fontSize: '28px' }}>{project.title}</h1>
            <p className="text-secondary" style={{ lineHeight: 1.6 }}>{project.synopsis}</p>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <button className="btn btn--secondary" onClick={() => navigate('/')}>
              重新构思
            </button>
            <button 
              className="btn btn--primary" 
              onClick={handleGenerateAll}
              disabled={Object.values(loadingMap).some(v => v) || allDone}
              style={{ minWidth: 160 }}
            >
              {allDone ? '分镜已全部生成' : '一键生成全部分镜'}
            </button>
          </div>
        </div>
      </div>

      <section className="card" style={{ marginBottom: 32 }}>
        <CharacterManager 
          characters={characters}
          onUpdate={async (idx, charUpdate) => {
            const char = characters[idx]
            if (char.id) {
              try {
                const updated = await updateCharacter(char.id, charUpdate)
                setCharacters(prev => {
                  const next = [...prev]
                  next[idx] = updated
                  return next
                })
                addToast('角色信息已更新', 'success')
              } catch (err) {
                addToast('更新角色失败', 'error')
              }
            }
          }}
          onAdd={async (newChar) => {
            if (!projectId) return
            try {
              const created = await createCharacter(projectId, newChar)
              setCharacters([...characters, created])
              addToast('角色已添加', 'success')
            } catch (err) {
              addToast('添加角色失败', 'error')
            }
          }}
          onRemove={async (idx) => {
            const char = characters[idx]
            if (char.id) {
              try {
                await deleteCharacter(char.id)
                setCharacters(characters.filter((_, i) => i !== idx))
                addToast('角色已移除', 'info')
              } catch (err) {
                addToast('移除角色失败', 'error')
              }
            }
          }}
        />
      </section>

      <div className="flex-col gap-6">
        <div className="section-label" style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 16 }}>
          剧集列表 ({project.episodes.length})
        </div>
        
        {project.episodes.map((ep: any, idx: number) => (
          <div key={idx} className="flex-col gap-0 card-wrapper">
            <div className={`card episode-card ${expandedEpisodes[idx] ? 'expanded' : ''}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '24px', position: 'relative', zIndex: 2 }}>
              <div style={{ flex: 1, cursor: 'pointer' }} onClick={() => toggleExpand(idx)}>
                <div className="flex items-center" style={{ marginBottom: 8, gap: 24 }}>
                  <h3 style={{ margin: 0, fontSize: '18px' }}>第 {idx + 1} 集: {ep.title}</h3>
                  {loadingMap[idx] ? (
                    <div className="badge badge--generating">
                      <div className="dot-pulse" />
                      生成中: {ep.shots.length} / {targetShots}
                    </div>
                  ) : ep.shots.length > 0 ? (
                    <Badge status="success" label={`${ep.shots.length} 个分镜已就绪`} />
                  ) : (
                    <Badge status="pending" label="待生成分镜" />
                  )}
                </div>
                <p className="text-sm text-secondary" style={{ maxWidth: 700 }}>{ep.synopsis}</p>
              </div>
              
              <div style={{ marginLeft: 24 }}>
                <button 
                  className={ep.shots.length === 0 ? "btn btn--primary" : "btn btn--secondary"}
                  onClick={(e) => { e.stopPropagation(); handleGenerateEpisode(idx, true); }}
                  disabled={loadingMap[idx]}
                  style={{ minWidth: 120 }}
                >
                  {loadingMap[idx] ? (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn--secondary btn--sm" style={{ color: 'var(--color-error)' }} onClick={(e) => { e.stopPropagation(); handleCancelEpisode(idx); }}>
                        停止生成
                      </button>
                      <span className="loader-sq" />
                    </div>
                  ) : (
                    ep.shots.length === 0 ? '生成分镜' : '重新生成'
                  )}
                </button>
              </div>
            </div>

            {expandedEpisodes[idx] && (
              <div className="shots-preview-panel">
                <div className="grid-shots-mini">
                  {/* Real shots */}
                  {ep.shots.map((shot: any) => (
                    <div key={shot.shot_index} className="shot-mini-card fadeIn">
                       <div className="shot-index-tag">#{shot.shot_index + 1}</div>
                       <p className="shot-prompt-mini">{shot.prompt}</p>
                    </div>
                  ))}
                  {/* Skeletons if loading */}
                  {loadingMap[idx] && Array.from({ length: Math.max(0, targetShots - ep.shots.length) }).map((_, i) => (
                    <div key={`skeleton-${i}`} className="shot-mini-card skeleton-pulse">
                      <div className="skeleton-line" style={{ width: '40%', height: '12px' }} />
                      <div className="skeleton-line" style={{ width: '90%', height: '10px' }} />
                      <div className="skeleton-line" style={{ width: '70%', height: '10px' }} />
                    </div>
                  ))}
                  {!loadingMap[idx] && ep.shots.length === 0 && (
                    <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--color-text-muted)' }}>
                      点击右侧按钮为您生成 {targetShots} 个电影级分镜
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div style={{ marginTop: 48, paddingTop: 24, borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'flex-end' }}>
        <button 
          className="btn btn--primary btn--lg" 
          disabled={!allDone}
          onClick={() => navigate(`/script/${projectId}`, { state: { script: project } })}
          style={{ minWidth: 240 }}
        >
          查看详细剧本 并 提交生成任务 →
        </button>
      </div>

      <style>{`
        .episode-card { transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); border-bottom: none; }
        .episode-card.expanded { border-bottom-left-radius: 0; border-bottom-right-radius: 0; border-color: var(--color-brand); }
        .shots-preview-panel { 
            background: #fcfcfd; 
            border: 1px solid var(--color-border); 
            border-top: none; 
            border-bottom-left-radius: 12px; 
            border-bottom-right-radius: 12px; 
            padding: 20px; 
            margin-top: -1px;
            box-shadow: inset 0 2px 4px rgba(0,0,0,0.02);
            animation: slideDown 0.3s ease-out;
        }
        .grid-shots-mini {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
            gap: 12px;
        }
        .shot-mini-card {
            background: white;
            border: 1px solid var(--color-border);
            border-radius: 8px;
            padding: 12px;
            font-size: 12px;
            position: relative;
        }
        .shot-index-tag {
            font-weight: 700;
            color: var(--color-brand);
            font-size: 10px;
            margin-bottom: 4px;
        }
        .shot-prompt-mini {
            color: var(--color-text-secondary);
            line-height: 1.4;
            display: -webkit-box;
            -webkit-line-clamp: 3;
            -webkit-box-orient: vertical;
            overflow: hidden;
        }
        .skeleton-pulse {
            background: linear-gradient(90deg, #f0f0f0 25%, #f8f8f8 50%, #f0f0f0 75%);
            background-size: 200% 100%;
            animation: pulse 1.5s infinite;
        }
        .skeleton-line { background: #e8e8e8; border-radius: 4px; margin-bottom: 8px; }
        
        .fadeIn { animation: fadeIn 0.5s ease-in; }
        
        @keyframes slideDown {
            from { opacity: 0; transform: translateY(-10px); }
            to { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        @keyframes pulse {
            0% { background-position: 200% 0; }
            100% { background-position: -200% 0; }
        }
        .loader-sq {
          width: 12px;
          height: 12px;
          border: 2px solid currentColor;
          border-bottom-color: transparent;
          border-radius: 50%;
          display: inline-block;
          animation: rotation 1s linear infinite;
        }
        @keyframes rotation {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </Layout>
  )
}
