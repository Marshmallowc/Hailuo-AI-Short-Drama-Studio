import { useState, useEffect } from 'react'
import { Character, getLibraryCharacters, deleteLibraryCharacter } from '../api/character'

interface CharacterLibraryModalProps {
  isOpen: boolean
  onClose: () => void
  onSelect: (character: Character) => void
}

export function CharacterLibraryModal({ isOpen, onClose, onSelect }: CharacterLibraryModalProps) {
  const [characters, setCharacters] = useState<Character[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (isOpen) {
      loadLibrary()
    }
  }, [isOpen])

  const loadLibrary = async () => {
    setLoading(true)
    try {
      const data = await getLibraryCharacters()
      setCharacters(data)
    } catch (err) {
      console.error('Failed to load character library:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleRemoveLibraryChar = async (e: React.MouseEvent, charId: string) => {
    e.stopPropagation()
    if (!window.confirm('确定要从角色库中永久删除此角色吗？\n该操作无法撤销。')) return
    
    try {
      await deleteLibraryCharacter(charId)
      setCharacters(prev => prev.filter(c => c.id !== charId))
    } catch (err) {
      alert('从库中删除失败，请稍后重试')
    }
  }

  if (!isOpen) return null

  const filteredCharacters = characters.filter((c: Character) => 
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.description?.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="modal-overlay" style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.6)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 2000,
      backdropFilter: 'blur(4px)'
    }}>
      <div className="modal-content card" style={{
        width: '90%',
        maxWidth: '800px',
        maxHeight: '85vh',
        display: 'flex',
        flexDirection: 'column',
        padding: 0,
        overflow: 'hidden',
        border: '1px solid var(--color-border)',
        boxShadow: '0 20px 40px rgba(0,0,0,0.2)'
      }}>
        <div style={{ padding: '24px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '20px' }}>角色库选拔 (Global Library)</h2>
            <p className="text-secondary text-sm mt-1">复用之前剧作中的精品角色原型</p>
          </div>
          <button className="btn-icon" onClick={onClose} style={{ fontSize: '24px' }}>&times;</button>
        </div>

        <div style={{ padding: '16px 24px', backgroundColor: 'var(--color-bg-secondary)' }}>
          <input 
            type="text" 
            className="input" 
            placeholder="搜索角色名、性格特征..." 
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: '100%' }}
          />
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px' }}>
               <div className="loader-sq" style={{ width: 32, height: 32 }} />
               <p className="mt-4 text-secondary">同步角色数据中...</p>
            </div>
          ) : filteredCharacters.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px', color: 'var(--color-text-muted)' }}>
               <div style={{ fontSize: '32px', marginBottom: '16px', opacity: 0.1 }}>EMPTY</div>
               <p>暂无匹配的角色</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
              {filteredCharacters.map((char: Character) => (
                <div key={char.id} className="library-card" style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: '12px',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  background: 'white',
                  position: 'relative'
                }} onClick={() => onSelect(char)}>
                  <div style={{ height: '140px', background: 'var(--color-bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' }}>
                    {char.image_url ? (
                      <img src={char.image_url} alt={char.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <span style={{ fontSize: '12px', color: '#999' }}>无预览图</span>
                    )}

                    {/* 右上角高亮删除按钮 */}
                    <button 
                      onClick={(e) => char.id && handleRemoveLibraryChar(e, char.id)}
                      title="从全局库中彻底删除"
                      style={{ 
                        position: 'absolute', 
                        top: '8px', 
                        right: '8px', 
                        border: 'none', 
                        background: 'rgba(255, 255, 255, 0.7)', 
                        backdropFilter: 'blur(8px)',
                        borderRadius: '50%', 
                        width: '24px', 
                        height: '24px', 
                        cursor: 'pointer', 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center', 
                        fontSize: '16px', 
                        color: '#ef4444', 
                        zIndex: 10,
                        boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
                        transition: 'transform 0.2s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
                      onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                    >
                      &times;
                    </button>
                  </div>
                  <div style={{ padding: '12px' }}>
                    <div style={{ fontWeight: 700, fontSize: '15px', color: 'var(--color-text)' }}>{char.name}</div>
                    <p className="line-clamp-2 mt-1" style={{ fontSize: '12px', color: 'var(--color-text-muted)', lineHeight: '1.4', margin: 0 }}>
                      {char.description || '暂无详细描述'}
                    </p>
                    <button className="btn btn--secondary btn--sm w-full mt-3" style={{ fontWeight: 600 }}>选拔出演</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <style>{`
        .library-card:hover { border-color: var(--color-brand); box-shadow: 0 12px 20px rgba(99,102,241,0.1); }
        .line-clamp-2 {
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
      `}</style>
    </div>
  )
}
