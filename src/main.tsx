import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app'
import { keepAppSize } from './lib/keep-app-size'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root element')

keepAppSize()
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
