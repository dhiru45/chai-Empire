import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/globals.css'
import { ChaiApp } from './app/ChaiApp'
import { gameController } from './app/GameController'

void gameController.boot().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ChaiApp />
    </StrictMode>,
  )
})
