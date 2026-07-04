import { useEffect, useState } from 'react'
import LegacyApp from '../legacy/App'
import { persistGame } from '../legacy/game/persistence'
import type { GameState } from '../legacy/game/types'
import { hydrateStoreFromPersistence, useGameStore } from '../legacy/store/gameStore'
import { gameController } from './GameController'
import { GameScreen } from './GameScreen'
import { useUiStore } from './store'

/** Root router: new 3D game (default) · legacy 2D prototype (until M2 parity). */
export function ChaiApp() {
  const screen = useUiStore((s) => s.screen)
  if (screen === 'legacy') return <LegacyMode />
  if (screen === 'game') return <GameScreen />
  return <MenuScreen />
}

function MenuScreen() {
  const hasSave = useUiStore((s) => s.hasSave)
  const booted = useUiStore((s) => s.booted)
  const [name, setName] = useState('My Tapri')

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-bg-primary px-6 text-cream">
      <div className="text-center">
        <p className="text-6xl">☕</p>
        <h1 className="mt-2 text-4xl font-black tracking-tight text-gold">Chai Tycoon</h1>
        <p className="mt-1 text-sm text-muted">From one roadside cart to an empire.</p>
      </div>
      <div className="w-full max-w-xs space-y-3">
        {hasSave ? (
          <button
            type="button"
            className="min-h-13 w-full rounded-xl bg-gold text-base font-bold text-black"
            onClick={() => gameController.continueGame()}
          >
            Continue
          </button>
        ) : null}
        <div className="rounded-xl border border-brown bg-bg-surface p-3">
          <label className="text-xs uppercase tracking-widest text-muted" htmlFor="stall-name">
            Name your stall
          </label>
          <input
            id="stall-name"
            value={name}
            maxLength={24}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-brown bg-bg-card px-3 py-2 text-cream outline-none focus:border-gold"
          />
          <button
            type="button"
            disabled={!booted}
            className="mt-3 min-h-12 w-full rounded-xl bg-orange font-bold text-white disabled:opacity-40"
            onClick={() => gameController.newGame(name.trim())}
          >
            {hasSave ? 'Start over' : 'Start your cart'}
          </button>
        </div>
        <button
          type="button"
          className="w-full py-2 text-center text-xs text-muted underline"
          onClick={() => useUiStore.setState({ screen: 'legacy' })}
        >
          Play the classic 2D prototype
        </button>
      </div>
      <p className="text-[0.65rem] text-muted">v0.1 “First Cart”</p>
    </div>
  )
}

function LegacyMode() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    void hydrateStoreFromPersistence().then(() => {
      if (!cancelled) setReady(true)
    })
    const flush = () => persistGame(useGameStore.getState() as GameState)
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      flush()
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg-primary text-muted">
        Loading classic prototype…
      </div>
    )
  }
  return (
    <div className="relative">
      <button
        type="button"
        className="fixed right-2 top-2 z-50 rounded-full border border-brown bg-bg-surface px-3 py-1.5 text-xs text-gold"
        onClick={() => useUiStore.setState({ screen: 'menu' })}
      >
        ← Chai Tycoon 3D
      </button>
      <LegacyApp />
    </div>
  )
}
