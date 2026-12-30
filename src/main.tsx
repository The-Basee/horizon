import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app'
import { keepPage } from './lib/keep-page'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root element')

keepPage()
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
