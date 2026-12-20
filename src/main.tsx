import { Boundary } from './components/Boundary'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/space-grotesk/index.css'
import './styles/base.css'
import './styles/workspace.css'
import './styles/dialogs.css'
import './styles/projects.css'
import { App } from './app/App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary module="workspace">
      <App />
    </Boundary>
  </StrictMode>,
)
