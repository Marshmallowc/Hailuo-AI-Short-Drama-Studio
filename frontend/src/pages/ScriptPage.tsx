import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { Layout } from '../components/Layout'
import { submitShots, getProjectStatus } from '../api/video'
import type { ProjectSchema, VideoTask, CharacterSchema, RhythmAnalysisSchema } from '../types'
import { useToast } from '../hooks/useToast'
import { Badge } from '../components/Badge'
import { RhythmAnalyzer } from '../components/RhythmAnalyzer'

import { useProject } from '../context/ProjectContext'

export function ScriptPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const { setCurrentProjectId } = useProject()
  const location = useLocation()
  const navigate = useNavigate()
  
  useEffect(() => {
    if (projectId) {
      setCurrentProjectId(projectId);
    }
  }, [projectId, setCurrentProjectId]);

  const { toasts, addToast, removeToast } = useToast()

  const [project, setProject] = useState<ProjectSchema | null>(
    (location.state as any)?.script || null
  )
  const [loading, setLoading] = useState(false)
  const [fetching, setFetching] = useState(!project)
  const [tasks, setTasks] = useState<VideoTask[]>([])
  const [submittingShots, setSubmittingShots] = useState<Record<string, boolean>>({})
  const [exporting, setExporting] = useState(false)
  const [isPreviewMode, setIsPreviewMode] = useState(false)
  const [expandedEpisodes, setExpandedEpisodes] = useState<Record<number, boolean>>({})
  
  const [analyzingEpisode, setAnalyzingEpisode] = useState<number | null>(null)
  const [rhythmAnalysis, setRhythmAnalysis] = useState<RhythmAnalysisSchema | null>(null)

  // Initialize expanded state once project is loaded
  useEffect(() => {
    if (project?.episodes) {
      const initial: Record<number, boolean> = {};
      project.episodes.forEach(ep => {
        initial[ep.episode_index] = true;
      });
      setExpandedEpisodes(initial);
    }
  }, [project?.episodes]);

  const toggleEpisode = (index: number) => {
    setExpandedEpisodes(prev => ({ ...prev, [index]: !prev[index] }));
  };

  const toggleAll = (expand: boolean) => {
    if (!project) return;
    const next: Record<number, boolean> = {};
    project.episodes.forEach(ep => {
      next[ep.episode_index] = expand;
    });
    setExpandedEpisodes(next);
  };

  useEffect(() => {
    const hydrate = async () => {
      if (!projectId) return;
      try {
        const { getProject } = await import('../api/script');
        const data = await getProject(projectId);
        setProject(data);
      } catch (err) {
        addToast('获取剧本失败', 'error');
      } finally {
        setFetching(false);
      }
    };

    if (projectId) {
      hydrate();
      getProjectStatus(projectId).then(res => setTasks(res.tasks)).catch(() => {})
    }
  }, [projectId]);

  async function handleExportWord() {
    if (!projectId) return
    setExporting(true)
    try {
      const { exportProjectToWord } = await import('../api/script')
      await exportProjectToWord(projectId)
      addToast('剧本已导出', 'success')
    } catch (err) {
      addToast('导出失败，请重试', 'error')
    } finally {
      setExporting(false)
    }
  }

  if (fetching) {
    return (
      <Layout>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
          <div className="loader-sq" style={{ width: 40, height: 40 }} />
        </div>
      </Layout>
    )
  }

  if (!project || !projectId) {
    return (
      <Layout toasts={toasts} onDismissToast={removeToast}>
        <div style={{ textAlign: 'center', paddingTop: 80 }}>
          <div style={{ fontSize: 32, marginBottom: 24, fontWeight: 700, opacity: 0.1 }}>SCRIPT</div>
          <h2>未找到脚本数据。</h2>
          <p className="text-secondary mt-2">请确保您已开启对应项目并生成了大纲。</p>
          <button className="btn btn--primary mt-6" onClick={() => navigate('/')}>
            重新开始
          </button>
        </div>
      </Layout>
    )
  }

  const totalShots = project.episodes.reduce((sum, ep) => sum + ep.shots.length, 0)
  const submittedCount = tasks.length

  async function handleConfirm() {
    if (!projectId) return
    setLoading(true)
    try {
      const res = await submitShots(projectId)
      if (res.submitted === 0) {
        addToast('没有新分镜需要提交', 'info')
      } else {
        addToast(`已成功提交 ${res.submitted} 条生成任务`, 'success')
      }
      navigate(`/progress/${projectId}`, { state: { script: project } })
    } catch (err) {
      addToast(err instanceof Error ? err.message : '提交失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  async function handleAnalyzeRhythm(episodeIndex: number) {
    if (!projectId) return
    setAnalyzingEpisode(episodeIndex)
    try {
      const { analyzeRhythm } = await import('../api/script')
      const res = await analyzeRhythm(projectId, episodeIndex)
      setRhythmAnalysis(res.analysis)
      addToast(`第 ${episodeIndex + 1} 集节奏诊断完成`, 'success')
    } catch (err) {
      addToast('诊断失败，请检查脚本内容', 'error')
    } finally {
      setAnalyzingEpisode(null)
    }
  }

  async function handleSingleSubmit(shotId: string) {
    if (!projectId) return
    setSubmittingShots(prev => ({ ...prev, [shotId]: true }))
    try {
      const res = await submitShots(projectId, [shotId])
      if (res.submitted > 0) {
        addToast('分镜已提交生成', 'success')
      } else {
        addToast('提交失败：分镜 ID 不匹配，请尝试刷新页面后重试', 'error')
      }
      const statusRes = await getProjectStatus(projectId)
      setTasks(statusRes.tasks)
    } catch (err) {
      addToast(err instanceof Error ? err.message : '提交失败', 'error')
    } finally {
      setSubmittingShots(prev => ({ ...prev, [shotId]: false }))
    }
  }

  const cleanUUIDs = (text: string) => {
    if (!text) return '';
    const uuidPattern = /[(\[（]?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[)\]）]?/gi;
    let out = text.replace(uuidPattern, '');
    out = out.replace(/\s*(\(\s*\)|（\s*）)/g, '').replace(/\s+\[\s*\]/g, '');
    return out.trim();
  };

  const GENERAL_REQUIREMENTS = `保持人物一致性和场景一致性。整体呈现为极度逼真的电影级写实风格。输出分辨率为4K（3840×2160），画面清晰锐利，细节层次极其丰富。皮肤纹理、骨骼结构、发丝、破损的布料纹理均需真实可见，无过度磨皮或AI涂抹感。 动作需严格符合真实物理规律：包括由于饥饿和虚弱导致的重心不稳、肢体无力感、布料随微风或缓慢移动产生的自然摆动。避免任何不合理的瞬移、关节扭曲或穿模现象。 画面质量要求：高动态范围（HDR-like），自然阴郁的光影过渡，无噪点、无压缩伪影、无闪烁（no flickering）、无多余肢体或畸变（no extra fingers, no deformation）。输出为一个完整、自然衔接的动态片段。`;

  async function handleCopyBlueprint(shot: any) {
    const timeline = shot.action_beats ? `\n[动作轴 / Timeline]\n${shot.action_beats.split(';').map((b: string) => '- ' + b.trim()).join('\n')}` : '';
    
    const blueprint = `[剧目背景 / BACKGROUND]
${project?.synopsis || '暂无简介'}

[分镜细节 / SHOT DETAILS]
- 起始描述: ${cleanUUIDs(shot.first_frame || '未定义')}
- 终点描述: ${cleanUUIDs(shot.last_frame || '未定义')}
- 摄影运镜: ${shot.camera_meta || shot.camera_instruction || 'Auto'}
- 氛围光影: ${shot.env_meta || 'Hyper-realistic Cinema'}${timeline}

[通用要求 / GENERAL REQUIREMENTS]
${GENERAL_REQUIREMENTS}`;

    try {
      await navigator.clipboard.writeText(blueprint);
      addToast('分镜蓝图（含背景与通用要求）已复制', 'success');
    } catch (err) {
      addToast('复制失败，请手动选择复制', 'error');
    }
  }


  // --- Character Editing Logic ---
  const [editingChar, setEditingChar] = useState<CharacterSchema | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  const [libraryChars, setLibraryChars] = useState<CharacterSchema[]>([]);
  const [savingChar, setSavingChar] = useState(false);

  const openEditModal = (char: CharacterSchema) => {
    setEditingChar({ ...char });
    setShowLibrary(false);
  };

  const handleUpdateChar = async () => {
    if (!editingChar || !editingChar.id || !projectId) return;
    setSavingChar(true);
    try {
      const { updateCharacter } = await import('../api/character');
      const updated = await updateCharacter(editingChar.id, editingChar);
      setProject(prev => {
        if (!prev) return null;
        return {
          ...prev,
          characters: prev.characters.map(c => c.id === updated.id ? updated : c)
        };
      });
      addToast('角色信息已更新', 'success');
      setEditingChar(null);
    } catch (err) {
      addToast('更新失败', 'error');
    } finally {
      setSavingChar(false);
    }
  };

  const handlePickFromLibrary = async () => {
    try {
      const { getLibraryCharacters } = await import('../api/character');
      const data = await getLibraryCharacters();
      setLibraryChars(data);
      setShowLibrary(true);
    } catch (err) {
      addToast('获取角色库失败', 'error');
    }
  };

  const selectLibraryChar = (libChar: CharacterSchema) => {
    if (!editingChar) return;
    setEditingChar({
      ...editingChar,
      image_url: libChar.image_url,
      description: libChar.description || editingChar.description,
    });
    setShowLibrary(false);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingChar) return;
    try {
      const { uploadCharacterPhoto } = await import('../api/character');
      const { url } = await uploadCharacterPhoto(file);
      setEditingChar({ ...editingChar, image_url: url });
      addToast('照片已上传', 'success');
    } catch (err) {
      addToast('上传失败', 'error');
    }
  };

  return (
    <Layout 
      toasts={toasts} 
      onDismissToast={removeToast}
      actions={
        <div className="flex items-center gap-4 mr-2">
          <button 
            className="btn-text-action" 
            onClick={() => toggleAll(!Object.values(expandedEpisodes).every(v => v))}
            style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-brand)', background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}
          >
            {Object.values(expandedEpisodes).every(v => v) ? '收起全部' : '展开全部'}
          </button>
          <div style={{ width: 1, height: 16, background: 'var(--color-border)' }}></div>
          <button 
            className="btn btn--secondary btn--sm" 
            onClick={handleExportWord}
            disabled={exporting}
          >
            {exporting ? '...' : '导出 Word'}
          </button>
          <div className="preview-toggle-wrap" style={{ margin: 0, paddingRight: 8, borderRight: '1px solid var(--color-border)' }}>
            <span className="toggle-label" style={{ fontSize: '12px' }}>{isPreviewMode ? '预览' : '工作流'}</span>
            <div 
              onClick={() => setIsPreviewMode(!isPreviewMode)}
              style={{ 
                width: 32, 
                height: 18, 
                background: isPreviewMode ? 'var(--color-brand)' : '#cbd5e1',
                borderRadius: 9,
                position: 'relative',
                cursor: 'pointer',
                transition: 'background 0.3s'
              }}
            >
              <div style={{ 
                width: 12, 
                height: 12, 
                background: 'white', 
                borderRadius: '50%', 
                position: 'absolute',
                top: 3,
                left: isPreviewMode ? 17 : 3,
                transition: 'left 0.3s'
              }} />
            </div>
          </div>
        </div>
      }
    >
      <div className={`workspace-header ${isPreviewMode ? 'no-print' : ''}`} style={{ marginBottom: 32 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div>
            <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
              <span className="badge badge--success">{project.genre}</span>
              <span className="text-sm text-muted">{project.episodes.length} 集 · {totalShots} 个分镜</span>
            </div>
            <h1 style={{ fontSize: '28px' }}>{project.title}</h1>
          </div>
          <div className="flex items-center gap-6">
            <Badge status={submittedCount === totalShots ? 'success' : 'processing'} label={submittedCount === totalShots ? '全部已提交' : `已提交 ${submittedCount}/${totalShots}`} />
          </div>
        </div>
        <p className="text-secondary mt-4" style={{ maxWidth: 800 }}>{project.synopsis}</p>
      </div>

      {!isPreviewMode ? (
        <div className="flex-col gap-10">
          {project.episodes.map((ep) => {
            const isExpanded = expandedEpisodes[ep.episode_index];
            return (
              <section key={ep.episode_index} className="episode-section">
                <div 
                  className="episode-header-clickable active-on-hover"
                  onClick={() => toggleEpisode(ep.episode_index)}
                  style={{ 
                    borderLeft: '4px solid var(--color-brand)', 
                    padding: '12px 16px', 
                    marginBottom: isExpanded ? '24px' : '0', 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: 12,
                    cursor: 'pointer',
                    borderRadius: '0 8px 8px 0',
                    transition: 'all 0.2s',
                    background: isExpanded ? 'transparent' : '#f8fafc'
                  }}
                >
                  <svg 
                    width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
                    style={{ 
                      transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                      transition: 'transform 0.3s ease',
                      color: 'var(--color-brand)'
                    }}
                  >
                    <polyline points="9 18 15 12 9 6"></polyline>
                  </svg>
                  <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: 12 }}>
                    第 {ep.episode_index + 1} 集: {ep.title}
                    {!isExpanded && (
                      <span style={{ fontSize: '13px', fontWeight: 500, color: '#64748b', background: '#f1f5f9', padding: '2px 8px', borderRadius: '4px' }}>
                        {ep.shots.length} 个分镜已折叠
                      </span>
                    )}
                  </h2>
                  <div style={{ height: 1, flex: 1, background: 'linear-gradient(to right, var(--color-border), transparent)' }}></div>
                  <button 
                    className="btn btn--brand-outline btn--xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAnalyzeRhythm(ep.episode_index);
                    }}
                    disabled={analyzingEpisode === ep.episode_index}
                    style={{ borderRadius: '20px', padding: '4px 14px', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' }}
                  >
                    {analyzingEpisode === ep.episode_index ? '正在脱水...' : '诊断节奏'}
                  </button>
                </div>
                
                {isExpanded && (
                  <div className="flex-col gap-6 fadeIn">
                    {ep.shots.map((shot) => {
                      const task = tasks.find(t => t.shot_id === shot.id)
                      const isSubmitting = shot.id ? submittingShots[shot.id] : false
                      
                      return (
                        <div key={shot.id || shot.shot_index} className="blueprint-card">
                          <div className="blueprint-header">
                            <div className="flex items-center gap-3">
                              <span className="blueprint-index">分镜 {String(shot.shot_index + 1).padStart(2, '0')}</span>
                              {task ? (
                                <Badge status={task.status} />
                              ) : (
                                <Badge status="pending" label="等待生成" />
                              )}
                            </div>
                            
                            <div className="flex items-center gap-4">
                               <button 
                                  className="btn btn--secondary btn--xs"
                                  onClick={() => handleCopyBlueprint(shot)}
                                >
                                  复制蓝图
                                </button>
                              {!task && shot.id && (
                                <button 
                                  className="btn btn--primary btn--xs" 
                                  onClick={() => handleSingleSubmit(shot.id!)}
                                  disabled={isSubmitting}
                                >
                                  {isSubmitting ? '提交中...' : '提交生成'}
                                </button>
                              )}
                              {task?.status === 'success' && (
                                <button 
                                  className="btn btn--brand-outline btn--xs" 
                                  onClick={() => navigate(`/gallery/${projectId}`, { state: { script: project } })}
                                >
                                  查看产出
                                </button>
                              )}
                            </div>
                          </div>
                          
                          <div className="blueprint-body">
                            <div className="blueprint-main">
                              {shot.first_frame ? (
                                <div className="flex-col gap-6">
                                  <div className="frame-block frame-start">
                                    <div className="frame-label">起始 / 首帧描述</div>
                                    <p className="frame-content">“{cleanUUIDs(shot.first_frame)}”</p>
                                  </div>
                                  <div className="frame-block frame-end">
                                    <div className="frame-label">终点 / 尾帧描述</div>
                                    <p className="frame-content">“{cleanUUIDs(shot.last_frame || '')}”</p>
                                  </div>
                                  
                                  {shot.action_beats ? (
                                    <div className="blueprint-timeline">
                                      <div className="timeline-label">动作轴 / Timeline</div>
                                      <div className="timeline-beats">
                                        {shot.action_beats.split(';').map((beat, i) => (
                                          <div key={i} className="timeline-beat-item">{beat.trim()}</div>
                                        ))}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="blueprint-timeline" style={{ opacity: 0.4, borderLeftColor: '#cbd5e1', background: 'transparent' }}>
                                      <div className="timeline-label" style={{ color: '#94a3b8' }}>动作轴 / Timeline</div>
                                      <div className="timeline-beats" style={{ fontSize: '11px', fontStyle: 'italic' }}>暂无时间轴细节反馈，请尝试重新生成此剧集以获取。</div>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="frame-block">
                                  <div className="frame-label">剧本原始描述</div>
                                  <p className="frame-content">{shot.prompt}</p>
                                </div>
                              )}
                            </div>
    
                            <div className="blueprint-specs">
                              <div className="spec-group">
                                <span className="spec-header">摄影参数 / Camera</span>
                                <p className="spec-value">{shot.camera_meta || shot.camera_instruction || 'AI 自动运镜'}</p>
                              </div>
                              <div className="spec-group">
                                <span className="spec-header">环境氛围 / Atmosphere</span>
                                <p className="spec-value spec-accent">{shot.env_meta || '电影级动态光影'}</p>
                              </div>
                              <div className="spec-footer">
                                <span className="spec-footer-item">{shot.duration}s</span>
                                <span className="spec-footer-divider">/</span>
                                <span className="spec-footer-item">{shot.resolution}</span>
                                <span className="spec-footer-divider">/</span>
                                <span className="spec-footer-item">超写实渲染</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="production-layout">
          <div className="production-page">
            <header className="production-header">
              <h1 className="production-title">{project.title}</h1>
              <div className="production-meta">{project.genre} · 共 {project.episodes.length} 集</div>
            </header>

            <section style={{ marginBottom: 60 }}>
              <div className="production-section-title">剧目梗概</div>
              <p style={{ lineHeight: 1.8, color: '#334155' }}>{project.synopsis}</p>
            </section>

            {project.characters && project.characters.length > 0 && (
              <section style={{ marginBottom: 60 }}>
                <div className="production-section-title">登场角色</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 32 }}>
                  {project.characters.map((char: CharacterSchema) => (
                    <div key={char.id} style={{ display: 'flex', gap: 16 }}>
                      {char.image_url && (
                        <div style={{ width: 80, height: 100, flexShrink: 0, borderRadius: 4, overflow: 'hidden', background: '#f1f5f9' }}>
                          <img src={char.image_url} alt={char.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        </div>
                      )}
                      <div style={{ flex: 1 }}>
                        <div className="flex justify-between items-start">
                          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>{char.name} <span style={{ fontSize: 12, fontWeight: 400, color: '#64748b' }}>({char.role === 'protagonist' ? '主角' : '配角'})</span></div>
                          <button 
                            className="btn btn--secondary btn--xs no-print"
                            onClick={() => openEditModal(char)}
                          >
                            编辑
                          </button>
                        </div>
                        <p style={{ fontSize: 13, color: '#475569', margin: 0 }}>{char.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {project.episodes.map(ep => {
              const isExpanded = expandedEpisodes[ep.episode_index];
              return (
                <div key={ep.episode_index} style={{ marginTop: 60 }}>
                  <div 
                    className="active-on-hover"
                    onClick={() => toggleEpisode(ep.episode_index)}
                    style={{ 
                      borderTop: '2px solid #e2e8f0', 
                      paddingTop: 40, 
                      cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                   >
                    <div style={{ textAlign: 'center', marginBottom: 40 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-brand)', marginBottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                        <svg 
                          width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
                          style={{ 
                            transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                            transition: 'transform 0.3s ease'
                          }}
                        >
                          <polyline points="9 18 15 12 9 6"></polyline>
                        </svg>
                        EPISODE {ep.episode_index + 1}
                      </div>
                      <h2 style={{ fontSize: 24, fontWeight: 900 }}>{ep.title}</h2>
                      {isExpanded && <p style={{ fontSize: 14, fontStyle: 'italic', color: '#64748b', marginTop: 12, maxWidth: 500, marginInline: 'auto' }}>{ep.synopsis}</p>}
                      {!isExpanded && <p style={{ fontSize: 12, color: '#94a3b8', marginTop: 8 }}>点击展开查看分镜详情 ({ep.shots.length})</p>}
                    </div>
  
                    {isExpanded && ep.shots.map((shot, idx) => (
                      <div key={shot.id} className="production-shot" style={{ animation: 'fadeIn 0.3s ease' }}>
                        <div className="production-shot-header">
                          <span className="production-shot-index">SHOT {idx + 1}</span>
                        </div>
                        
                        {shot.first_frame ? (
                          <>
                            <div className="production-shot-frame">
                              <span className="production-frame-tag tag--start">起始</span>
                              {cleanUUIDs(shot.first_frame)}
                            </div>
                            <div className="production-shot-frame">
                              <span className="production-frame-tag tag--end">终点</span>
                              {cleanUUIDs(shot.last_frame || '')}
                            </div>
                          </>
                        ) : (
                          <p style={{ fontStyle: 'italic' }}>{shot.prompt}</p>
                        )}
                          {shot.action_beats && (
                            <div className="production-shot-timeline" style={{
                              marginTop: '16px',
                              padding: '12px',
                              backgroundColor: '#f8fafc',
                              borderRadius: '6px',
                              borderLeft: '3px solid var(--color-brand)',
                              fontSize: '13px'
                            }}>
                              <div style={{ fontWeight: 800, fontSize: '11px', color: 'var(--color-brand)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                [ 动作轴 / Timeline ]
                              </div>
                              <div style={{ lineHeight: '1.6', color: '#334155' }}>
                                {shot.action_beats.split(';').map((beat, i) => (
                                  <div key={i} style={{ marginBottom: i === (shot.action_beats?.split(';').length ?? 0) - 1 ? 0 : '4px' }}>
                                    {beat.trim()}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
  
                        <div className="production-specs">
                          <span>摄影: {shot.camera_meta || '35mm Lens'}</span>
                          <span>氛围: {shot.env_meta || 'Directing lighting'}</span>
                          <span>规格: {shot.duration}s / {shot.resolution}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Editing Modal */}
      {editingChar && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 640 }}>
            <div className="flex justify-between items-center mb-6">
              <h2 style={{ margin: 0 }}>编辑出演角色</h2>
              <button className="btn btn--secondary btn--xs" onClick={() => setEditingChar(null)}>关闭</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 200px', gap: 24 }}>
              <div className="flex-col gap-4">
                <div className="form-group">
                  <label className="form-label">角色姓名</label>
                  <input 
                    className="input" 
                    value={editingChar.name} 
                    onChange={e => setEditingChar({...editingChar, name: e.target.value})}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">角色简介</label>
                  <textarea 
                    className="textarea" 
                    value={editingChar.description || ''} 
                    onChange={e => setEditingChar({...editingChar, description: e.target.value})}
                    style={{ minHeight: 120 }}
                  />
                </div>
              </div>

              <div className="flex-col gap-4 items-center">
                <label className="form-label">角色剧照</label>
                <div style={{ width: 160, height: 200, borderRadius: 8, overflow: 'hidden', background: '#f1f5f9', border: '1px solid #e2e8f0' }}>
                  {editingChar.image_url ? (
                    <img src={editingChar.image_url} alt="portrait" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 12 }}>无图片</div>
                  )}
                </div>
                
                <div className="flex-col gap-2 w-full">
                  <button className="btn btn--secondary btn--full btn--xs" onClick={() => document.getElementById('photo-upload')?.click()}>
                    本地上传
                  </button>
                  <button className="btn btn--brand-outline btn--full btn--xs" onClick={handlePickFromLibrary}>
                    从角色库选择
                  </button>
                  <input type="file" id="photo-upload" hidden accept="image/*" onChange={handlePhotoUpload} />
                </div>
              </div>
            </div>

            <div className="flex justify-end mt-8 border-top pt-6" style={{ borderTop: '1px solid #e2e8f0' }}>
              <button className="btn btn--primary" style={{ padding: '10px 40px' }} onClick={handleUpdateChar} disabled={savingChar}>
                {savingChar ? '正在保存...' : '确认更新'}
              </button>
            </div>
          </div>

          {/* Library Picker (Sub-modal) */}
          {showLibrary && (
            <div className="modal-overlay" style={{ zIndex: 1100, background: 'rgba(0,0,0,0.4)' }}>
              <div className="modal-content" style={{ maxWidth: 800 }}>
                <div className="flex justify-between items-center mb-6">
                  <h3 style={{ margin: 0 }}>角色库选择</h3>
                  <button className="btn btn--secondary btn--xs" onClick={() => setShowLibrary(false)}>返回</button>
                </div>
                
                <div className="library-grid">
                  {libraryChars.map(libChar => (
                    <div key={libChar.id} className="library-item" onClick={() => selectLibraryChar(libChar)}>
                      <div className="library-item-img">
                        <img src={libChar.image_url} alt={libChar.name} />
                      </div>
                      <div className="library-item-name">{libChar.name}</div>
                    </div>
                  ))}
                  {libraryChars.length === 0 && (
                    <div style={{ gridColumn: '1/-1', paddingTop: 40, paddingBottom: 40, textAlign: 'center', opacity: 0.5 }}>角色库为空</div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {!isPreviewMode && (
        <div className="sticky-footer">
          <div className="flex items-center justify-between" style={{ maxWidth: 1000, margin: '0 auto' }}>
            <div>
              <p className="text-sm font-semibold uppercase tracking-tight">项目就绪状态</p>
              <p className="text-xs text-muted">当前已就绪: {submittedCount} / {totalShots} 个分镜</p>
            </div>
            <div className="flex gap-4">
              <button className="btn btn--secondary" onClick={() => navigate('/')} disabled={loading}>
                放弃重来
              </button>
              <button
                id="confirm-submit-btn"
                className="btn btn--primary btn--lg"
                onClick={handleConfirm}
                disabled={loading || submittedCount === totalShots}
                style={{ minWidth: 280 }}
              >
                {loading ? '正在同步到云端...' : submittedCount > 0 ? `提交剩余 ${totalShots - submittedCount} 条任务` : `一键全速生成 (${totalShots} 条分镜)`}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .episode-section { margin-bottom: 48px; }

        .active-on-hover:hover {
          background-color: rgba(99, 102, 241, 0.03) !important;
        }
        
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .fadeIn { animation: fadeIn 0.3s ease forwards; }
        
        .line-clamp-3 {
          display: -webkit-box;
          -webkit-line-clamp: 3;
          line-clamp: 3;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }

        /* Modal Styles */
        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0,0,0,0.6);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          backdrop-filter: blur(4px);
        }
        .modal-content {
          background: white;
          border-radius: 16px;
          padding: 32px;
          width: 90%;
          box-shadow: 0 25px 50px -12px rgb(0 0 0 / 0.25);
          animation: modal-pop 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        @keyframes modal-pop {
          from { transform: scale(0.95); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }

        .library-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
          gap: 16px;
          max-height: 400px;
          overflow-y: auto;
          padding-right: 8px;
        }
        .library-item {
          cursor: pointer;
          border-radius: 8px;
          overflow: hidden;
          background: #f8fafc;
          border: 2px solid transparent;
          transition: all 0.2s;
        }
        .library-item:hover {
          border-color: var(--color-brand);
          transform: translateY(-2px);
        }
        .library-item-img {
          aspect-ratio: 3/4;
          width: 100%;
        }
        .library-item-img img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .library-item-name {
          padding: 8px;
          font-size: 12px;
          font-weight: 600;
          text-align: center;
        }

        /* Blueprint Card Styles */
        .blueprint-card {
          background: #fdfdfe;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          overflow: hidden;
          transition: border-color 0.2s, box-shadow 0.2s;
        }
        .blueprint-card:hover {
          border-color: #cbd5e1;
          box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);
        }

        .blueprint-header {
          padding: 12px 20px;
          background: #f8fafc;
          border-bottom: 1px solid #e2e8f0;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .blueprint-index {
          font-family: 'JetBrains Mono', 'Monaco', monospace;
          font-weight: 900;
          font-size: 13px;
          color: #1e293b;
          letter-spacing: 0.1em;
        }

        .blueprint-body {
          display: grid;
          grid-template-columns: 1fr 280px;
          min-height: 180px;
        }

        .blueprint-main {
          padding: 24px;
          background-image: radial-gradient(#e2e8f0 0.5px, transparent 0.5px);
          background-size: 20px 20px;
        }

        .frame-block {
          position: relative;
        }
        .frame-start { border-left: 3px solid var(--color-brand); padding-left: 16px; }
        .frame-end { border-left: 3px solid #1e293b; padding-left: 16px; }

        .blueprint-timeline {
          margin-top: 16px;
          padding: 12px 16px;
          background: rgba(99, 102, 241, 0.04);
          border-left: 3px solid #6366f1;
          border-radius: 4px;
        }

        .timeline-label {
          font-size: 10px;
          font-weight: 800;
          color: #6366f1;
          text-transform: uppercase;
          margin-bottom: 6px;
          letter-spacing: 0.05em;
        }

        .timeline-beats {
          font-size: 13px;
          color: #334155;
          line-height: 1.5;
        }

        .timeline-beat-item {
          margin-bottom: 4px;
        }

        .frame-label {
          font-size: 10px;
          font-weight: 800;
          color: #64748b;
          margin-bottom: 6px;
          letter-spacing: 0.05em;
        }

        .frame-content {
          font-size: 14px;
          line-height: 1.6;
          color: #334155;
          font-style: italic;
          margin: 0;
        }

        .blueprint-specs {
          padding: 24px;
          background: #fdfdfe;
          border-left: 1px dashed #e2e8f0;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .spec-header {
          font-size: 10px;
          font-weight: 900;
          color: #94a3b8;
          text-transform: uppercase;
          display: block;
          margin-bottom: 6px;
          letter-spacing: 0.05em;
        }

        .spec-value {
          font-size: 12px;
          font-weight: 700;
          color: #1e293b;
          margin: 0;
          line-height: 1.4;
        }
        .spec-accent { color: #6366f1; }

        .spec-footer {
          margin-top: auto;
          padding-top: 12px;
          border-top: 1px solid #f1f5f9;
          display: flex;
          gap: 8px;
          font-family: monospace;
          font-size: 11px;
          color: #94a3b8;
        }

        .btn--xs {
          padding: 4px 10px;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          border-radius: 6px;
        }
        
        .btn--brand-outline {
          border: 1px solid var(--color-brand);
          color: var(--color-brand);
          background: transparent;
        }
        .btn--brand-outline:hover {
          background: #eff6ff;
        }

        .sticky-footer {
          position: sticky;
          bottom: 24px;
          margin-top: 64px;
          background: rgba(255, 255, 255, 0.9);
          backdrop-filter: blur(12px);
          padding: 20px 32px;
          border-radius: 16px;
          border: 1px solid rgba(226, 232, 240, 0.8);
          box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
          z-index: 100;
        }
      `}</style>
      {rhythmAnalysis && (
        <RhythmAnalyzer 
          analysis={rhythmAnalysis} 
          onClose={() => setRhythmAnalysis(null)} 
        />
      )}
    </Layout>
  )
}
