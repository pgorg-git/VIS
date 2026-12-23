import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { Confirmed, confirmationFromUrl } from './components/Confirmed'
import { LegalSheet } from './components/Legal'
import { setLang } from './i18n'
import type { LegalDoc } from './legalTexts'
import './styles.css'
import './glass.css'
import { applyStoredTheme } from './theme'
import { installSlidingSelection } from './slideSelect'
import { installViewportFix } from './viewport'
import { installA11y } from './a11y'

registerSW({ immediate: true })
installViewportFix()
installA11y()
applyStoredTheme()
installSlidingSelection()

// opened from the link in the sign-up e-mail: only confirm, don't start the web app
const confirmation = confirmationFromUrl()

// public pages for the store listings: …/VIS/?legal=privacy | terms | imprint (&lang=en)
const params = new URLSearchParams(location.search)
const legal = params.get('legal') as LegalDoc | null
if (legal) setLang(params.get('lang') === 'en' ? 'en' : 'de')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {legal && ['privacy', 'terms', 'imprint'].includes(legal) ? <LegalSheet doc={legal} standalone />
      : confirmation ? <Confirmed error={confirmation.error} /> : <App />}
  </StrictMode>,
)
