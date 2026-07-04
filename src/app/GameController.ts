import { SaveManager } from '../platform/save/saveManager'
import { IdbStore, LocalStorageStore } from '../platform/save/stores'
import { TIME_BALANCE } from '../content/balance/time'
import type { Command } from '../sim/core/commands'
import { Simulation } from '../sim/core/engine'
import type { SimEvent } from '../sim/core/events'
import { hashLabel } from '../sim/core/rng'
import type { World } from '../sim/core/world'
import { createWorld } from '../sim/createWorld'
import { runOfflineDays } from '../sim/offline'
import { CUSTOMERS_BY_ID } from '../content/customers'
import { QUESTS } from '../content/quests'
import { STORIES, type StoryId } from '../content/stories'
import { selectEvening } from '../sim/selectors/evening'
import { selectHud } from '../sim/selectors/hud'
import { selectPlanning } from '../sim/selectors/planning'
import { selectQuests } from '../sim/selectors/quests'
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
  private savedAt: string | null = null
  private activityId = 1

  constructor() {
    this.saves = new SaveManager([new LocalStorageStore(), new IdbStore()])
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void this.saveNow()
    })
  }

  /** Load persisted state; called once before the menu renders. */
  async boot(): Promise<void> {
    try {
      const loaded = await this.saves.loadWithMeta()
      if (loaded) {
        this.savedWorld = loaded.world
        this.savedAt = loaded.savedAt
      } else {
        this.savedWorld = await this.saves.importLegacyPrototype()
        this.savedAt = null
      }
    } catch {
      this.savedWorld = null
      this.savedAt = null
    }
    useUiStore.setState({ hasSave: this.savedWorld !== null, booted: true })
  }

  newGame(companyName: string): void {
    const seed = (Date.now() ^ hashLabel(companyName || 'My Tapri')) >>> 0
    const world = createWorld({ seed, companyName: companyName || 'My Tapri' })
    this.attach(new Simulation(world))
  }

  /**
   * Resumes the saved world, first fast-forwarding whole business days that
   * elapsed while the app was closed (capped, conservative — see
   * sim/offline.ts). Skipped entirely for gaps under a day, so a brief
   * app-switch never disturbs an in-progress morning or service phase.
   */
  continueGame(): void {
    if (!this.savedWorld) return
    const world = structuredClone(this.savedWorld)
    const sim = new Simulation(world)
    if (this.savedAt) {
      const elapsedMs = Date.now() - new Date(this.savedAt).getTime()
      const elapsedDays = Math.min(
        TIME_BALANCE.offlineDayCap,
        Math.floor(elapsedMs / (24 * 60 * 60 * 1000)),
      )
      if (elapsedDays >= 1) {
        const summary = runOfflineDays(sim, elapsedDays)
        useUiStore.setState({ offlineSummary: summary })
      }
    }
    this.attach(sim)
  }

  private attach(sim: Simulation): void {
    this.sim = sim
    useUiStore.setState({ screen: 'game', speed: 1, activity: [] })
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
        quests: [],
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

  toggleQuests(open?: boolean): void {
    useUiStore.setState((s) => ({ questsOpen: open ?? !s.questsOpen }))
  }

  dismissOfflineSummary(): void {
    useUiStore.setState({ offlineSummary: null })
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
      if (e.type === 'PhaseChanged' && e.phase === 'morning') useUiStore.setState({ activity: [] })
      if (e.type === 'LevelUp') useUiStore.setState({ levelUp: e.level })
      const toast = this.toastFor(e)
      if (toast) useUiStore.setState({ toast })
      this.logActivity(e)
      for (const l of this.eventListeners) l(e)
    }
    if (phaseChanged) {
      this.pushAll()
      void this.saveNow()
    }
  }

  /** Feeds the on-screen "what just happened" strip during service. */
  private logActivity(e: SimEvent): void {
    let entry: { text: string; tone: 'good' | 'bad' } | null = null
    if (e.type === 'CustomerServed') {
      const name = CUSTOMERS_BY_ID.get(e.customerId)?.name ?? 'A customer'
      entry = { text: `☕ Served ${name} — ₹${e.price}`, tone: 'good' }
    } else if (e.type === 'CustomerLeft') {
      const name = CUSTOMERS_BY_ID.get(e.customerId)?.name ?? 'A customer'
      const why: Record<typeof e.reason, string> = {
        price: 'found it too pricey',
        full: 'saw a full queue',
        patience: 'tired of waiting',
        stock: 'we were sold out',
        mistake: 'got the wrong order',
      }
      entry = { text: `💨 ${name} left — ${why[e.reason]}`, tone: 'bad' }
    }
    if (!entry) return
    const finalEntry = entry
    useUiStore.setState((s) => ({
      activity: [{ id: this.activityId++, ...finalEntry }, ...s.activity].slice(0, 4),
    }))
  }

  private toastFor(e: SimEvent): string | null {
    switch (e.type) {
      case 'CommandRejected':
        return e.reason
      case 'StaffResigned':
        return `${e.name} has resigned.`
      case 'EquipmentJammed':
        return 'The kettle jammed! Service is stalled until it clears.'
      case 'SupplierDealBroken':
        return 'A supplier deal fell through — the commitment was missed.'
      case 'SupplierDealCompleted':
        return 'A supplier deal was honored in full — trust grows.'
      case 'QuestCompleted': {
        const quest = QUESTS.find((q) => q.id === e.questId)
        if (!quest) return 'Quest completed!'
        return `🏆 ${quest.title} complete! +₹${quest.rewardCash}, +${quest.rewardXp} XP`
      }
      case 'StoryAdvanced': {
        const story = STORIES[e.storyId as StoryId]
        const name = story ? CUSTOMERS_BY_ID.get(story.customerId)?.name : undefined
        return e.completed ? `${name ?? 'A regular'}'s story concludes.` : `${name ?? 'A regular'} has more to say.`
      }
      case 'TierUpgraded':
        return 'Your cart is now a proper stall!'
      default:
        return null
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
      quests: selectQuests(world),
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
