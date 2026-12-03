import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/plus-jakarta-sans'
import './index.css'
import App from './App'
import { ToastProvider, FuncionarioProvider } from './lib/contexto'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <FuncionarioProvider>
          <App />
        </FuncionarioProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
)
