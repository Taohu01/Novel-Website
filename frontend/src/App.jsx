import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import FogTransition from './components/FogTransition'
import NovelLayout from './components/NovelLayout'
import ProtectedRoute from './components/ProtectedRoute'
import { Loading } from './components/ui'
import AuthPage from './pages/AuthPage'
import ChapterEditorRoute from './pages/ChapterEditor'
import CharacterProfile from './pages/CharacterProfile'
import Characters from './pages/Characters'
import Dashboard from './pages/Dashboard'
import Landing from './pages/Landing'
import { GlobalNotes, NovelNotes } from './pages/Notes'
import NovelChapters from './pages/NovelChapters'
import Novels from './pages/Novels'
import NovelSettings from './pages/NovelSettings'
import Trash from './pages/Trash'

// The relationship map pulls in the graph library; load it only when opened.
const Relationships = lazy(() => import('./pages/Relationships'))

export default function App() {
  return (
    <>
      <FogTransition />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/signin" element={<AuthPage key="signin" mode="signin" />} />
        <Route path="/signup" element={<AuthPage key="signup" mode="signup" />} />

        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/home" element={<Dashboard />} />
          <Route path="/novels" element={<Novels />} />
          <Route path="/novels/:novelId" element={<NovelLayout />}>
            <Route index element={<NovelChapters />} />
            <Route path="characters" element={<Characters />} />
            <Route path="characters/:characterId" element={<CharacterProfile />} />
            <Route
              path="relationships"
              element={
                <Suspense fallback={<Loading />}>
                  <Relationships />
                </Suspense>
              }
            />
            <Route path="notes" element={<NovelNotes />} />
            <Route path="settings" element={<NovelSettings />} />
          </Route>
          <Route path="/notes" element={<GlobalNotes />} />
          <Route path="/trash" element={<Trash />} />
        </Route>

        {/* Full-screen writing view, outside the main layout */}
        <Route
          path="/novels/:novelId/chapters/:chapterId"
          element={
            <ProtectedRoute>
              <ChapterEditorRoute />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
