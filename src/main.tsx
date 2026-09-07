import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
const AdminApp = lazy(() => import('./admin/AdminApp'))
const PreviewApp = lazy(() => import('./preview/PreviewApp'))
import './styles.css'
import './tablet.css'

const Root = window.location.pathname === '/preview' ? PreviewApp : window.location.pathname.startsWith('/admin') ? AdminApp : App

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<p role="status">불러오는 중…</p>}><Root /></Suspense>
  </StrictMode>,
)
