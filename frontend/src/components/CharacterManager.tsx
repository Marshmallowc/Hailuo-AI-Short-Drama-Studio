import React, { useState, useRef } from 'react'
import { Character, uploadCharacterPhoto, saveToLibrary } from '../api/character'
import { CharacterLibraryModal } from './CharacterLibraryModal'

interface CharacterManagerProps {
  characters: Character[]
  onAdd: (char: Character) => void
  onRemove: (index: number) => void
  onUpdate?: (index: number, char: Partial<Character>) => void
  projectId?: string
}

export function CharacterManager({ characters, onAdd, onRemove, onUpdate }: CharacterManagerProps) {
  const [name, setName] = useState('')
  const [role, setRole] = useState('protagonist')
  const [description, setDescription] = useState('')
  const [bodyType, setBodyType] = useState('')
  const [personality, setPersonality] = useState('')
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState<number | 'new' | null>(null)
  
  const existingFileInputRef = useRef<HTMLInputElement>(null)
  const [activeUpdateIndex, setActiveUpdateIndex] = useState<number | null>(null)
  const [libraryUpdateIndex, setLibraryUpdateIndex] = useState<number | null>(null)
  const [showSourcePicker, setShowSourcePicker] = useState<number | 'new' | null>(null)
  const [isLibraryOpen, setIsLibraryOpen] = useState(false)
  const [savingId, setSavingId] = useState<string | null>(null)

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>, target: number | 'new') {
    const file = e.target.files?.[0]
    if (!file) return
    
    setUploading(target)
    try {
      const { url } = await uploadCharacterPhoto(file)
      if (target === 'new') {
        setImageUrl(url)
      } else if (onUpdate) {
        onUpdate(target, { image_url: url })
      }
    } catch (err) {
      alert('图片上传失败')
    } finally {
      setUploading(null)
      setShowSourcePicker(null)
    }
  }

  const openSourcePicker = (index: number | 'new') => {
    setShowSourcePicker(index)
  }

  const handleSourceSelect = (source: 'local' | 'library') => {
    if (showSourcePicker === null) return

    if (source === 'local') {
      if (showSourcePicker === 'new') {
        document.getElementById('new-photo-upload')?.click()
      } else {
        setActiveUpdateIndex(showSourcePicker)
        existingFileInputRef.current?.click()
      }
    } else {
      if (showSourcePicker === 'new') {
        setLibraryUpdateIndex(null)
      } else {
        setLibraryUpdateIndex(showSourcePicker)
      }
      setIsLibraryOpen(true)
      setShowSourcePicker(null)
    }
  }

  function handleAdd() {
    if (!name) return
    onAdd({
      name,
      role: role as 'protagonist' | 'supporting',
      description,
      body_type: bodyType,
      personality: personality,
      image_url: imageUrl || undefined
    })
    // Reset form
    setName('')
    setRole('protagonist')
    setDescription('')
    setBodyType('')
    setPersonality('')
    setImageUrl(null)
  }

  async function handleSaveToLibrary(charId: string) {
    if (savingId) return
    setSavingId(charId)
    try {
      await saveToLibrary(charId)
      alert('角色已成功存入库')
    } catch (error) {
      alert('保存失败')
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div className="flex-col gap-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 style={{ fontSize: '18px' }}>出演阵容 (Cast)</h3>
          <span className="text-muted text-sm">AI 已根据剧情生成角色，您可以快速选拔适配形象。</span>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button className="btn btn--secondary" onClick={() => { setLibraryUpdateIndex(null); setIsLibraryOpen(true); }} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700 }}>LIB</span>
            角色选拔库
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '20px' }}>
        {characters.map((char, index) => (
          <div key={index} className="card" style={{ padding: '16px', position: 'relative', display: 'flex', flexDirection: 'column', gap: '12px', border: '1px solid var(--color-border)' }}>
            {/* 出演阵容中暂时不需要删除功能，已按需注释 */}
            {/* 
            <button 
              onClick={(e) => { e.stopPropagation(); onRemove(index); }}
              title="从本项目移除"
              style={{ 
                position: 'absolute', 
                top: '10px', 
                right: '10px', 
                border: 'none', 
                background: 'rgba(255, 255, 255, 0.7)', 
                backdropFilter: 'blur(8px)',
                borderRadius: '50%', 
                width: '28px', 
                height: '28px', 
                cursor: 'pointer', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center', 
                fontSize: '18px', 
                color: '#ef4444', 
                zIndex: 100,
                boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
              onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
            >
              ×
            </button>
            */}
            
            {char.image_url ? (
              <div className="character-image-wrap">
                <img src={char.image_url} alt={char.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <div className="character-image-overlay">
                  <button className="btn btn--primary btn--xs" style={{ minWidth: '100px' }} onClick={() => openSourcePicker(index)}>重选形象</button>
                </div>
              </div>
            ) : (
              <div className="character-slot-placeholder" style={{ width: '100%', aspectRatio: '1/1', height: '220px' }} onClick={() => openSourcePicker(index)}>
                <div style={{ fontSize: '32px', opacity: 0.5 }}>👤</div>
                <div style={{ fontSize: '13px', fontWeight: 700 }}>设置剧照</div>
                {uploading === index && (
                  <div style={{ position: 'absolute', inset: 0, background: 'rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 'var(--radius-lg)' }}>
                    <span className="loader-sq"></span>
                  </div>
                )}
              </div>
            )}
            
            <div>
              <div className="flex justify-between items-center" style={{ marginBottom: '4px' }}>
                <p className="font-semibold" style={{ fontSize: '15px' }}>{char.name}</p>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button 
                    className="btn btn--secondary btn--sm" 
                    onClick={(e) => { e.stopPropagation(); char.id && handleSaveToLibrary(char.id); }}
                    disabled={savingId === char.id || !char.id}
                    style={{ fontSize: '10px', padding: '2px 6px' }}
                  >
                    {savingId === char.id ? '存入中' : '存入库'}
                  </button>
                  <div className={`badge ${char.role === 'protagonist' ? 'badge--processing' : 'badge--pending'}`} style={{ padding: '0 6px', fontSize: '10px' }}>
                    {char.role === 'protagonist' ? '主角' : '配角'}
                  </div>
                </div>
              </div>
              <p className="line-clamp-2" style={{ fontSize: '12px', color: '#64748b', lineHeight: '1.4', margin: 0 }}>{char.description || '暂无详细描述'}</p>
            </div>
          </div>
        ))}

        {/* Add Character Card */}
        <div className="card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', border: '1.5px dashed var(--color-border)' }}>
          <div 
            className="character-slot-placeholder" 
            style={{ width: '100%', height: '140px' }}
            onClick={() => imageUrl ? setImageUrl(null) : openSourcePicker('new')}
          >
            {imageUrl ? (
              <img src={imageUrl} alt="preview" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'var(--radius-lg)' }} />
            ) : (
              <>
                <div style={{ fontSize: '24px', opacity: 0.5 }}>+</div>
                <div style={{ fontSize: '12px' }}>预设形象</div>
              </>
            )}
            {uploading === 'new' && (
              <div style={{ position: 'absolute', inset: 0, background: 'rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 'var(--radius-lg)' }}>
                <span className="loader-sq"></span>
              </div>
            )}
          </div>
          <div className="form-group" style={{ gap: '6px' }}>
            <input 
              className="input" 
              placeholder="姓名" 
              value={name} 
              onChange={e => setName(e.target.value)} 
              style={{ padding: '6px 10px', fontSize: '12px' }}
            />
            <button 
              className="btn btn--primary btn--full" 
              disabled={!name}
              onClick={handleAdd}
              style={{ padding: '6px' }}
            >
              确认添加
            </button>
          </div>
        </div>
      </div>

      {/* Source Picker Modal */}
      {showSourcePicker !== null && (
        <div className="source-picker-overlay" onClick={() => setShowSourcePicker(null)}>
          <div className="source-picker-modal" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 style={{ margin: 0, fontSize: '18px' }}>选择剧照来源</h3>
              <button className="btn btn--secondary btn--xs" onClick={() => setShowSourcePicker(null)}>取消</button>
            </div>
            <p className="text-secondary text-sm">请选择为您心仪的角色分配合适的视觉形象</p>
            
            <div className="source-picker-grid">
              <div className="source-tile" onClick={() => handleSourceSelect('library')}>
                <div className="source-tile-icon">🎭</div>
                <div className="source-tile-label">从角色库选拔</div>
                <div className="source-tile-desc">使用已有的精品角色原型，保持视觉统一</div>
              </div>
              <div className="source-tile" onClick={() => handleSourceSelect('local')}>
                <div className="source-tile-icon">📸</div>
                <div className="source-tile-label">本地上传</div>
                <div className="source-tile-desc">上传您自己拍摄或设计的角色照片</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hidden inputs for character update */}
      <input 
        type="file" 
        ref={existingFileInputRef} 
        hidden 
        accept="image/*" 
        onChange={(e) => activeUpdateIndex !== null && handleFileChange(e, activeUpdateIndex)} 
      />
      <input 
        type="file" 
        id="new-photo-upload"
        hidden 
        accept="image/*" 
        onChange={(e) => handleFileChange(e, 'new')} 
      />

      <CharacterLibraryModal 
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        onSelect={(char) => {
          if (libraryUpdateIndex !== null) {
            onUpdate?.(libraryUpdateIndex, { 
              image_url: char.image_url, 
              description: char.description || characters[libraryUpdateIndex as number].description 
            })
            setLibraryUpdateIndex(null)
          } else {
            onAdd(char)
          }
          setIsLibraryOpen(false)
        }}
      />
    </div>
  )
}
