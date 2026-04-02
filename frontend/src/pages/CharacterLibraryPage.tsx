import { useState, useEffect, useRef } from 'react'
import { Layout } from '../components/Layout'
import { Modal } from '../components/Modal'
import { Character, getLibraryCharacters, deleteCharacter, uploadCharacterPhoto, createLibraryCharacter } from '../api/character'
import { useToast } from '../hooks/useToast'

export function CharacterLibraryPage() {
  const [characters, setCharacters] = useState<Character[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [charToDelete, setCharToDelete] = useState<Character | null>(null)
  const [newName, setNewName] = useState('')
  const [newGender, setNewGender] = useState('female')
  const [newImageUrl, setNewImageUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { toasts, addToast, removeToast } = useToast()

  useEffect(() => {
    loadLibrary()
  }, [])

  const loadLibrary = async () => {
    setLoading(true)
    try {
      const data = await getLibraryCharacters()
      setCharacters(data)
    } catch (err) {
      console.error('Failed to load character library:', err)
      addToast('加载角色库失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const { url } = await uploadCharacterPhoto(file)
      setNewImageUrl(url)
    } catch (err) {
      addToast('上传图片失败', 'error')
    } finally {
      setUploading(false)
    }
  }

  const handleAddSubmit = async () => {
    if (!newName) return addToast('请输入姓名', 'error')
    try {
      const newChar = await createLibraryCharacter({
        name: newName,
        gender: newGender,
        image_url: newImageUrl || undefined,
        role: 'supporting'
      })
      setCharacters(prev => [newChar, ...prev])
      addToast('角色已加入库', 'success')
      setIsAdding(false)
      // Reset
      setNewName('')
      setNewGender('female')
      setNewImageUrl(null)
    } catch (err) {
      addToast('创建失败', 'error')
    }
  }

  const handleDeleteTrigger = (char: Character) => {
    setCharToDelete(char)
    setIsDeleteModalOpen(true)
  }

  const confirmDelete = async () => {
    if (!charToDelete || !charToDelete.id) return
    try {
      await deleteCharacter(charToDelete.id)
      setCharacters(prev => prev.filter(c => c.id !== charToDelete.id))
      addToast('角色已从库中移除', 'success')
      setIsDeleteModalOpen(false)
    } catch (err) {
      addToast('删除失败', 'error')
    }
  }

  const filteredCharacters = characters.filter(c => 
    c.name.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <Layout toasts={toasts} onDismissToast={removeToast}>
      <div className="workspace-header" style={{ marginBottom: 32, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 style={{ marginBottom: 12, fontSize: '28px' }}>角色库 (Cast Library)</h1>
          <p className="text-secondary" style={{ lineHeight: 1.6 }}>
            管理常用角色资产。库中角色仅保留：**姓名、性别、参考图**。
          </p>
        </div>
        <button className="btn btn--primary btn--lg" onClick={() => setIsAdding(true)}>
          + 新增角色资产
        </button>
      </div>

      {isAdding && (
        <div className="card fadeIn" style={{ padding: '24px', marginBottom: 32, border: '2px solid var(--color-brand)' }}>
          <h3 style={{ marginBottom: 20 }}>新增角色</h3>
          <div style={{ display: 'flex', gap: '24px' }}>
            <div 
              style={{ width: '160px', height: '160px', borderRadius: '12px', background: '#f0f2f5', cursor: 'pointer', overflow: 'hidden', border: '1px dashed var(--color-border)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              onClick={() => fileInputRef.current?.click()}
            >
              {newImageUrl ? (
                <img src={newImageUrl} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-muted)' }}>IMAGE</div>
                  <div className="text-xs text-brand mt-2">{uploading ? '上传中...' : '上传照片'}</div>
                </div>
              )}
            </div>
            
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group">
                <label className="label">角色姓名</label>
                <input className="input" placeholder="输入角色名..." value={newName} onChange={e => setNewName(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="label">标注/性别</label>
                <div style={{ display: 'flex', gap: '12px' }}>
                   {['male', 'female', 'robot'].map(g => (
                     <button 
                       key={g}
                       className={`btn ${newGender === g ? 'btn--primary' : 'btn--secondary'}`}
                       style={{ flex: 1, height: '44px' }}
                       onClick={() => setNewGender(g)}
                     >
                       {g === 'female' ? '少女/女性' : g === 'male' ? '少年/男性' : '其他/非人'}
                     </button>
                   ))}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
                <button className="btn btn--secondary" style={{ flex: 1 }} onClick={() => setIsAdding(false)}>取消</button>
                <button className="btn btn--primary" style={{ flex: 1 }} onClick={handleAddSubmit} disabled={!newName || uploading}>确认保存</button>
              </div>
            </div>
          </div>
          <input type="file" ref={fileInputRef} hidden accept="image/*" onChange={handleUpload} />
        </div>
      )}

      <div className="card" style={{ padding: '16px 24px', marginBottom: 32, backgroundColor: 'var(--color-bg-secondary)' }}>
        <input 
          type="text" 
          className="input" 
          placeholder="快速搜索已存角色..." 
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: '100%', maxWidth: '400px' }}
        />
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '100px' }}>
          <div className="loader-sq" style={{ width: 48, height: 48 }} />
          <p className="mt-4 text-secondary">正在开启角色库...</p>
        </div>
      ) : filteredCharacters.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '100px', backgroundColor: 'white', borderRadius: '16px', border: '1px dashed var(--color-border)' }}>
          <div style={{ fontSize: '64px', marginBottom: '24px', opacity: 0.1 }}>EMPTY</div>
          <h3>这里还没有角色</h3>
          <p className="text-secondary mt-2">点击右上角“新增角色资产”手动添加，或在大纲页面保存角色。</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '24px' }}>
          {filteredCharacters.map(char => (
            <div key={char.id} className="card library-card-item fadeIn has-delete-action" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', borderRadius: '16px' }}>
              <div style={{ height: '300px', backgroundColor: '#f0f2f5', position: 'relative' }}>
                {char.image_url ? (
                  <img src={char.image_url} alt={char.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', color: '#999' }}>
                    NO IMAGE
                  </div>
                )}
                <button 
                  className="btn-delete-premium" 
                  onClick={() => char && handleDeleteTrigger(char)}
                  style={{ '--delete-btn-top': '8px', '--delete-btn-right': '8px' } as any}
                  title="从库中删除"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6"/>
                  </svg>
                </button>
                <div style={{ position: 'absolute', bottom: '0', left: '0', right: '0', padding: '32px 16px 16px', background: 'linear-gradient(to top, rgba(0,0,0,0.8), transparent)' }}>
                   <div style={{ color: 'white', fontSize: '20px', fontWeight: 700 }}>{char.name}</div>
                   <div style={{ color: 'rgba(255,255,255,0.9)', fontSize: '13px', marginTop: 6, display: 'flex', alignItems: 'center', gap: '6px' }}>
                     <span style={{ padding: '2px 8px', background: 'rgba(255,255,255,0.2)', borderRadius: '4px' }}>
                        {char.gender === 'female' ? '少女/女性' : char.gender === 'male' ? '少年/男性' : '其他'}
                     </span>
                   </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <style>{`
        .library-card-item { transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1); border: 1px solid var(--color-border); }
        .library-card-item:hover { transform: translateY(-8px); box-shadow: 0 16px 32px rgba(0,0,0,0.15); border-color: var(--color-brand); }
        .fadeIn { animation: fadeIn 0.4s ease-out; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
      <Modal 
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={confirmDelete}
        title="确认删除资产"
        message={`您确定要从角色库中永久删除《${charToDelete?.name}》吗？这将导致该角色无法在其他项目中快速导入。`}
        confirmLabel="确定删除"
        isDanger={true}
      />
    </Layout>
  )
}
