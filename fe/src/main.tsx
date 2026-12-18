import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'

import AccountGate from './components/AccountGate'
import ErrorBoundary from './components/ErrorBoundary'
import App from './App.tsx'
import { ToastProvider } from './context/ToastContext'
import { UserProvider } from './context/UserContext'
import { MiniPlayerProvider } from './player/MiniPlayerContext'
import { PreferencesProvider } from './preferences/PreferencesContext'
import './styles/tokens.css'
import './styles/base.css'

const container = document.getElementById('root')

if (!container) {
  throw new Error('The root element was not found in the document.')
}

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <PreferencesProvider>
        <ErrorBoundary>
          <ToastProvider>
            <UserProvider>
              <AccountGate>
                <MiniPlayerProvider>
                  <App />
                </MiniPlayerProvider>
              </AccountGate>
            </UserProvider>
          </ToastProvider>
        </ErrorBoundary>
      </PreferencesProvider>
    </BrowserRouter>
  </StrictMode>,
)
