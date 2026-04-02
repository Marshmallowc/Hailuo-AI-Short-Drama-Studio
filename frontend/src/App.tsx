import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { DashboardPage } from './pages/DashboardPage'
import { IdeaPage } from './pages/IdeaPage'
import OutlinePage from './pages/OutlinePage'
import { ScriptPage } from './pages/ScriptPage'
import { ProgressPage } from './pages/ProgressPage'
import { GalleryPage } from './pages/GalleryPage'
import { CharacterLibraryPage } from './pages/CharacterLibraryPage'

import { ProjectProvider } from './context/ProjectContext'

export default function App() {
  return (
    <BrowserRouter>
      <ProjectProvider>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/new" element={<IdeaPage />} />
          <Route path="/outline/:projectId" element={<OutlinePage />} />
          <Route path="/script/:projectId" element={<ScriptPage />} />
          <Route path="/progress/:projectId" element={<ProgressPage />} />
          <Route path="/gallery/:projectId" element={<GalleryPage />} />
          <Route path="/library" element={<CharacterLibraryPage />} />
        </Routes>
      </ProjectProvider>
    </BrowserRouter>
  )
}
