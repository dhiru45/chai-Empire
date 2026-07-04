import { SaveManager } from '../platform/save/saveManager'
import { IdbStore, LocalStorageStore } from '../platform/save/stores'
import type { Command } from '../sim/core/commands'
import { Simulation } from '../sim/core/engine'
import type { SimEvent } from '../sim/core/events'
import { hashLabel } from '../sim/core/rng'
import type { World } from '../sim/core/world'
import { createWorld } from '../sim/createWorld'
import { selectEvening } from '../sim/selectors/evening'
import { selectHud } from '../sim/selectors/hud'
import { selectPlanning } from '../sim/selectors/planning'
import { selectScene, type SceneModel } from '../sim/selectors/service'
import { selectService } from '../sim/selectors/service'
import { useUiStore } from './store'

/**
 * Owns the Simulation on the UI side: runs the rAF loop, applies play speed,
 * pushes selector view-models into the UI store, autosaves, and fans
 * SimEvents out to presentation listeners (3D scene emotes, toasts).
 */
export class GameController {
  private sim: Simulation | null = null
  private saves: SaveManager
  private rafId = 0
  private lastFrame = 0
  private uiAccumulator = 0
  private eventListeners = new Set<(e: SimEvent) => void>()
  private savedWorld: World | null = null

  constructor() {
    this.saves = new SaveManager([new LocalStorageStore(), new IdbStore()])
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void this.saveNow()
    })
  }

  /** Load persisted state; called once before the menu renders. */
  async boot(): Promise<void> {
    try {
      this.savedWorld = await this.saves.load()
      if (!this.savedWorld) this.savedWorld = await this.saves.importLegacyPrototype()
    } catch {
      this.savedWorld = null
    }
    useUiStore.setState({ hasSave: this.savedWorld !== null, booted: true })
  }

  newGame(companyName: string): void {
    const seed = (Date.now() ^ hashLabel(companyName || 'My Tapri')) >>> 0
    this.attach(createWorld({ seed, companyName: companyName || 'My Tapri' }))
  }

  continueGame(): void {
    if (!this.savedWorld) return
    this.attach(structuredClone(this.savedWorld))
  }

  private attach(world: World): void {
    this.sim = new Simulation(world)
    useUiStore.setState({ screen: 'game', speed: 1 })
    this.pushAll()
    void this.saveNow()
    this.startLoop()
  }

  quitToMenu(): void {
    void this.saveNow().then(() => {
      if (this.sim) this.savedWorld = this.sim.snapshot()
      this.stopLoop()
      this.sim = null
      useUiStore.setState({
        screen: 'menu',
        hasSave: this.savedWorld !== null,
        hud: null,
        planning: null,
        service: null,
        evening: null,
      })
    })
  }

  dispatch(command: Command): void {
    if (!this.sim) return
    this.sim.submit(command)
    // Drain immediately so morning planning feels instant (time stays frozen).
    this.handleEvents(this.sim.advance(250))
    this.pushAll()
  }

  setSpeed(speed: 1 | 4): void {
    useUiStore.setState({ speed })
  }

  /** Let the rest of the service day run at sim speed without waiting. */
  skipToEvening(): void {
    if (!this.sim) return
    this.handleEvents(this.sim.fastForwardToEvening())
    this.pushAll()
    void this.saveNow()
  }

  onSimEvent(listener: (e: SimEvent) => void): () => void {
    this.eventListeners.add(listener)
    return () => this.eventListeners.delete(listener)
  }

  /** Zero-copy scene read for the 3D layer (read-only contract). */
  sceneModel(): SceneModel | null {
    return this.sim ? this.sim.select(selectScene) : null
  }

  dismissLevelUp(): void {
    useUiStore.setState({ levelUp: null })
  }

  // ------------------------------------------------------------- internals

  private startLoop(): void {
    this.stopLoop()
    this.lastFrame = performance.now()
    const frame = (now: number) => {
      this.rafId = requestAnimationFrame(frame)
      const dt = Math.min(200, now - this.lastFrame)
      this.lastFrame = now
      if (!this.sim) return
      const speed = useUiStore.getState().speed
      const phase = this.sim.select((w) => w.time.phase)
      const events = this.sim.advance(phase === 'service' ? dt * speed : dt)
      if (events.length) this.handleEvents(events)
      // Refresh HUD/stats a few times a second, not per frame.
      this.uiAccumulator += dt
      if (this.uiAccumulator >= 250) {
        this.uiAccumulator = 0
        if (phase === 'service') this.pushHudAndService()
      }
    }
    this.rafId = requestAnimationFrame(frame)
  }

  private stopLoop(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId)
    this.rafId = 0
  }

  private handleEvents(events: SimEvent[]): void {
    let phaseChanged = false
    for (const e of events) {
      if (e.type === 'PhaseChanged' || e.type === 'DayCompleted') phaseChanged = true
      if (e.type === 'LevelUp') useUiStore.setState({ levelUp: e.level })
      if (e.type === 'CommandRejected') useUiStore.setState({ toast: e.reason })
      for (const l of this.eventListeners) l(e)
    }
    if (phaseChanged) {
      this.pushAll()
      void this.saveNow()
    }
  }

  private pushHudAndService(): void {
    if (!this.sim) return
    useUiStore.setState({
      hud: this.sim.select(selectHud),
      service: this.sim.select(selectService),
    })
  }

  private pushAll(): void {
    if (!this.sim) return
    const world = this.sim.snapshot()
    useUiStore.setState({
      hud: selectHud(world),
      planning: world.time.phase === 'morning' ? selectPlanning(world) : null,
      service: selectService(world),
      evening: world.time.phase === 'evening' ? selectEvening(world) : null,
    })
  }

  private async saveNow(): Promise<void> {
    if (!this.sim) return
    try {
      await this.saves.save(this.sim.snapshot())
    } catch {
      /* storage unavailable — in-memory play continues */
    }
  }
}

/** Singleton controller for the app. */
export const gameController = new GameController()
