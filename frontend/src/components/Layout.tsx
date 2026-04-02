import type { ReactNode } from 'react'
import { NavLink, useParams, useLocation, useNavigate } from 'react-router-dom'
import type { Toast } from '../hooks/useToast'

interface LayoutProps {
  children: ReactNode
  actions?: ReactNode
  toasts?: Toast[]
  onDismissToast?: (id: string) => void
}

import { useProject } from '../context/ProjectContext'

export function Layout({ children, actions, toasts = [], onDismissToast }: LayoutProps) {
  const { projectId: urlProjectId } = useParams()
  const { currentProjectId, setCurrentProjectId } = useProject()
  const location = useLocation()
  const navigate = useNavigate()

  // Use URL param if available, otherwise fallback to global context
  const activeProjectId = urlProjectId || currentProjectId

  const steps = [
    { name: '剧作 Drafting', path: `/outline/${activeProjectId}`, disabled: !activeProjectId },
    { name: '工坊 Studio', path: `/progress/${activeProjectId}`, disabled: !activeProjectId },
    { name: '库房 Gallery', path: `/gallery/${activeProjectId}`, disabled: !activeProjectId },
  ]

  return (
    <div className="app-layout">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar__brand" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
          <div className="logo-icon">H</div>
          <span className="brand-name">海螺 AI</span>
        </div>
        
        <nav className="sidebar__nav">
          <div className="sidebar__section-label">全局管理</div>
          <NavLink
            to="/"
            className={({ isActive }) => 
              `sidebar__item ${isActive && location.pathname === '/' ? 'sidebar__item--active' : ''}`
            }
          >
            <span className="sidebar__item-num">P</span>
            <span className="sidebar__item-name">所有项目 (Dashboard)</span>
          </NavLink>
          <NavLink
            to="/library"
            className={({ isActive }) => 
              `sidebar__item ${isActive ? 'sidebar__item--active' : ''}`
            }
          >
            <span className="sidebar__item-num">L</span>
            <span className="sidebar__item-name">角色库 (Cast Library)</span>
          </NavLink>

          {activeProjectId && (
            <>
              <div className="sidebar__section-label" style={{ marginTop: 24 }}>生产工作流</div>
              {steps.map((step, idx) => (
                <NavLink
                  key={idx}
                  to={step.path}
                  className={({ isActive }) => 
                    `sidebar__item ${isActive ? 'sidebar__item--active' : ''} ${step.disabled ? 'sidebar__item--disabled' : ''}`
                  }
                  onClick={(e) => step.disabled && e.preventDefault()}
                >
                  <span className="sidebar__item-num">{idx + 1}</span>
                  <span className="sidebar__item-name">{step.name}</span>
                </NavLink>
              ))}
            </>
          )}
        </nav>

        <div className="sidebar__footer">
          <div className="user-profile">
            <div className="avatar">AD</div>
            <div className="user-info">
              <div className="name">高级项目经理</div>
              <div className="role">腾讯重构版 v2.0</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-wrapper">
        <header className="main-header">
          <div className="header-left">
            <h2 className="page-title">
              {location.pathname === '/' ? '项目看板' : location.pathname === '/library' ? '角色库' : location.pathname === '/new' ? '新建剧作' : 
                steps.find(s => location.pathname === s.path || (urlProjectId && s.path.includes(urlProjectId)))?.name || '创意中心'}
            </h2>
          </div>
          <div className="header-right">
            {/* <button className="btn btn--secondary btn--sm">反馈问题</button> */}
            {actions}
            <button 
              className="btn btn--primary btn--sm" 
              onClick={() => {
                setCurrentProjectId(null);
                navigate('/new');
              }}
            >
              + 新建剧作
            </button>
          </div>
        </header>

        <main className="content-area">
          {children}
        </main>
      </div>


      {/* Toasts */}
      {toasts.length > 0 && (
        <div className="toast-container">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`toast toast--${t.type}`}
              onClick={() => onDismissToast?.(t.id)}
            >
              {t.message}
            </div>
          ))}
        </div>
      )}

      <style>{`
        .app-layout {
          display: flex;
          min-height: 100vh;
          background-color: var(--color-bg);
        }

        /* Sidebar Styles */
        .sidebar {
          width: 260px;
          background: var(--color-surface);
          border-right: 1px solid var(--color-border);
          display: flex;
          flex-direction: column;
          position: sticky;
          top: 0;
          height: 100vh;
          flex-shrink: 0;
          z-index: 10;
        }

        .sidebar__brand {
          padding: 32px 24px;
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .logo-icon {
          width: 32px;
          height: 32px;
          background: var(--color-brand);
          color: white;
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 20px;
          box-shadow: 0 4px 10px rgba(0, 82, 217, 0.2);
        }

        .brand-name {
          font-size: 18px;
          font-weight: 700;
          color: var(--color-text-primary);
          letter-spacing: -0.5px;
        }

        .sidebar__nav {
          flex: 1;
          padding: 0 16px;
        }

        .sidebar__section-label {
          padding: 12px 12px 8px;
          font-size: 12px;
          font-weight: 600;
          color: var(--color-text-muted);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .sidebar__item {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 16px;
          border-radius: 8px;
          text-decoration: none;
          color: var(--color-text-secondary);
          font-size: 14px;
          font-weight: 500;
          margin-bottom: 4px;
          transition: all var(--transition-fast);
        }

        .sidebar__item:hover:not(.sidebar__item--disabled) {
          background: #f2f3f5;
          color: var(--color-text-primary);
        }

        .sidebar__item--active {
          background: var(--color-brand-glow);
          color: var(--color-brand);
          font-weight: 600;
        }

        .sidebar__item-num {
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: #f2f3f5;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 11px;
          color: var(--color-text-muted);
        }

        .sidebar__item--active .sidebar__item-num {
          background: var(--color-brand);
          color: white;
        }

        .sidebar__item--disabled {
          opacity: 0.5;
          cursor: not-allowed;
          filter: grayscale(1);
        }

        .sidebar__footer {
          padding: 24px;
          border-top: 1px solid var(--color-border);
        }

        .user-profile {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .avatar {
          width: 36px;
          height: 36px;
          background: #e5e6eb;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
          font-weight: 600;
          color: var(--color-text-secondary);
        }

        .user-info .name {
          font-size: 13px;
          font-weight: 600;
          color: var(--color-text-primary);
        }

        .user-info .role {
          font-size: 11px;
          color: var(--color-text-muted);
        }

        /* Main Wrapper Styles */
        .main-wrapper {
          flex: 1;
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .main-header {
          height: 64px;
          background: var(--color-surface);
          border-bottom: 1px solid var(--color-border);
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 32px;
          position: sticky;
          top: 0;
          z-index: 5;
        }

        .page-title {
          font-size: 18px;
          font-weight: 600;
          color: var(--color-text-primary);
        }

        .header-right {
          display: flex;
          gap: 12px;
        }

        .content-area {
          flex: 1;
          padding: 32px;
          max-width: 1200px;
          width: 100%;
          margin: 0 auto;
        }

        .btn--sm {
          padding: 6px 16px;
          font-size: 13px;
        }
      `}</style>
    </div>
  )
}
