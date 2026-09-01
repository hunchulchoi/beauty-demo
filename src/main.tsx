import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { uiCopy } from './data/content'

function FoundationPreview() {
  return <main><h1>{uiCopy.welcomeTitle.ko}</h1></main>
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FoundationPreview />
  </StrictMode>,
)
