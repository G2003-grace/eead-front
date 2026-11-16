import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Racine from './Racine'
import Dialogues from './components/Dialogues'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Racine />
    <Dialogues />
  </StrictMode>,
)