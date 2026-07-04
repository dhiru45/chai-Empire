import { useEffect } from 'react'
import type { IngredientId } from '../content/ingredients'
import type { RecipeId } from '../content/recipes'
import { gameController } from './GameController'
import { StreetCanvas } from './StreetCanvas'
import { useUiStore } from './store'

function rupees(n: number): string {
  const rounded = Math.round(n * 100) / 100
  return `₹${Number.isInteger(rounded) ? rounded : rounded.toFixed(2)}`
}

export function GameScreen() {
  const hud = useUiStore((s) => s.hud)
  const toast = useUiStore((s) => s.toast)
  const levelUp = useUiStore((s) => s.levelUp)

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => useUiStore.setState({ toast: null }), 2600)
    return () => clearTimeout(id)
  }, [toast])

  if (!hud) return null
  return (
    <div className="flex h-dvh flex-col bg-bg-primary text-cream">
      {/* HUD */}
      <header className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          className="rounded-lg px-2 py-1 text-xs text-muted underline"
          onClick={() => gameController.quitToMenu()}
        >
          ← Menu
        </button>
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-bold text-gold">{hud.companyName}</span>
          <span className="text-xs text-muted">
            Day {hud.day} · {hud.weatherEmoji} {hud.clock}
          </span>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold text-gold">{rupees(hud.cash)}</p>
          <p className="text-[0.65rem] text-muted">
            Lv {hud.level} · {hud.xp}/{hud.xpForNext} XP
          </p>
        </div>
      </header>

      {/* 3D street */}
      <div className="min-h-0 flex-1">
        <StreetCanvas />
      </div>

      {/* Phase panel */}
      <section className="max-h-[46dvh] overflow-y-auto scroll-thin rounded-t-2xl border-t border-brown bg-bg-surface px-3 pb-4 pt-2">
        {hud.phase === 'morning' && <MorningPanel />}
        {hud.phase === 'service' && <ServicePanel />}
        {hud.phase === 'evening' && <EveningPanel />}
      </section>

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center">
          <p className="rounded-full bg-red/90 px-4 py-2 text-sm text-white">{toast}</p>
        </div>
      ) : null}
      {levelUp !== null ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6">
          <div className="level-burst w-full max-w-xs rounded-2xl border border-gold bg-bg-surface p-6 text-center">
            <p className="text-3xl">🎉</p>
            <p className="mt-2 text-xl font-bold text-gold">Level {levelUp}!</p>
            <p className="mt-1 text-sm text-muted">Your reputation as an entrepreneur grows.</p>
            <button
              type="button"
              className="mt-4 min-h-12 w-full rounded-xl bg-gold font-semibold text-black"
              onClick={() => gameController.dismissLevelUp()}
            >
              Continue
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function SectionTitle({ children }: { children: string }) {
  return <p className="mb-1 mt-3 text-xs font-semibold uppercase tracking-widest text-muted">{children}</p>
}

function MorningPanel() {
  const planning = useUiStore((s) => s.planning)
  if (!planning) return null
  const y = planning.yesterday
  return (
    <div>
      {/* Newspaper */}
      <div className="rounded-xl border border-brown bg-bg-card p-3">
        <p className="text-center text-[0.65rem] uppercase tracking-[0.3em] text-muted">
          {planning.newspaper.masthead} — Day {planning.newspaper.day}
        </p>
        <p className="mt-1 text-center font-serif text-sm font-semibold">
          “{planning.newspaper.headline}”
        </p>
        {y ? (
          <p className="mt-2 text-center text-xs text-muted">
            Yesterday: served {y.served}, profit{' '}
            <span className={y.profit >= 0 ? 'text-green' : 'text-red'}>{rupees(y.profit)}</span>
          </p>
        ) : (
          <p className="mt-2 text-center text-xs text-muted">
            Your first morning. Buy milk, set prices, open up!
          </p>
        )}
      </div>

      <SectionTitle>Supplies</SectionTitle>
      <div className="space-y-1.5">
        {planning.ingredients.map((ing) => (
          <div key={ing.id} className="flex items-center gap-2 rounded-lg bg-bg-card px-2 py-1.5">
            <span className="text-lg">{ing.emoji}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm">
                {ing.name}
                {ing.perishable ? <span className="ml-1 text-[0.6rem] text-orange">spoils daily</span> : null}
              </p>
              <p className="text-xs text-muted">
                stock {ing.stock}
                {ing.unit} · pack {ing.packSize}
                {ing.unit} @ {rupees(ing.packPrice)}
                {ing.priceDeltaPct !== 0 ? (
                  <span className={ing.priceDeltaPct > 0 ? 'text-red' : 'text-green'}>
                    {' '}
                    ({ing.priceDeltaPct > 0 ? '+' : ''}
                    {ing.priceDeltaPct}%)
                  </span>
                ) : null}
              </p>
            </div>
            <button
              type="button"
              className="min-h-10 rounded-lg bg-gold px-3 text-sm font-semibold text-black disabled:opacity-35"
              disabled={ing.affordablePacks < 1}
              onClick={() =>
                gameController.dispatch({
                  type: 'BuyIngredient',
                  ingredientId: ing.id as IngredientId,
                  packs: 1,
                })
              }
            >
              Buy
            </button>
          </div>
        ))}
      </div>

      <SectionTitle>Menu & prices</SectionTitle>
      <div className="space-y-1.5">
        {planning.recipes.map((r) => (
          <div key={r.id} className="flex items-center gap-2 rounded-lg bg-bg-card px-2 py-1.5">
            <button
              type="button"
              aria-label={`toggle ${r.name}`}
              className={`min-h-10 min-w-10 rounded-lg border text-lg ${
                r.enabled ? 'border-gold bg-gold/15' : 'border-brown opacity-40'
              }`}
              onClick={() =>
                gameController.dispatch({
                  type: 'SetRecipeEnabled',
                  recipeId: r.id as RecipeId,
                  enabled: !r.enabled,
                })
              }
            >
              {r.emoji}
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-sm">{r.name}</p>
              <p className="text-xs text-muted">
                cost {rupees(r.unitCost)} · margin{' '}
                <span className={r.marginPct >= 40 ? 'text-green' : r.marginPct >= 15 ? 'text-gold' : 'text-red'}>
                  {r.marginPct}%
                </span>
                {r.price > r.expectedPrice ? <span className="text-orange"> · above usual ₹{r.expectedPrice}</span> : null}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="min-h-10 min-w-10 rounded-lg border border-brown text-lg"
                disabled={r.price <= r.minPrice}
                onClick={() =>
                  gameController.dispatch({ type: 'SetPrice', recipeId: r.id as RecipeId, price: r.price - 1 })
                }
              >
                −
              </button>
              <span className="w-10 text-center text-sm font-semibold text-gold">₹{r.price}</span>
              <button
                type="button"
                className="min-h-10 min-w-10 rounded-lg border border-brown text-lg"
                disabled={r.price >= r.maxPrice}
                onClick={() =>
                  gameController.dispatch({ type: 'SetPrice', recipeId: r.id as RecipeId, price: r.price + 1 })
                }
              >
                +
              </button>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="mt-4 min-h-13 w-full rounded-xl bg-orange text-base font-bold text-white"
        onClick={() => gameController.dispatch({ type: 'OpenShop' })}
      >
        ☀️ Open the cart
      </button>
    </div>
  )
}

function ServicePanel() {
  const service = useUiStore((s) => s.service)
  const speed = useUiStore((s) => s.speed)
  if (!service) return null
  return (
    <div>
      <div className="grid grid-cols-4 gap-2 text-center">
        <Stat label="Served" value={String(service.served)} />
        <Stat label="Lost" value={String(service.lostTotal)} tone={service.lostTotal > 0 ? 'bad' : undefined} />
        <Stat label="Revenue" value={rupees(service.revenue)} tone="good" />
        <Stat label="In queue" value={String(service.queueLength)} />
      </div>
      <div className="mt-3 flex gap-2">
        {([1, 4] as const).map((s) => (
          <button
            key={s}
            type="button"
            className={`min-h-11 flex-1 rounded-xl border text-sm font-semibold ${
              speed === s ? 'border-gold bg-gold text-black' : 'border-brown text-cream'
            }`}
            onClick={() => gameController.setSpeed(s)}
          >
            {s}× speed
          </button>
        ))}
        <button
          type="button"
          className="min-h-11 flex-1 rounded-xl border border-brown text-sm text-muted"
          onClick={() => gameController.skipToEvening()}
        >
          Skip day ⏭
        </button>
      </div>
      <p className="mt-2 text-center text-xs text-muted">
        {service.visitorsArrived}/{service.visitorsPlanned} of today's likely visitors have come by.
      </p>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-lg bg-bg-card px-1 py-2">
      <p className={`text-sm font-bold ${tone === 'good' ? 'text-green' : tone === 'bad' ? 'text-red' : 'text-cream'}`}>
        {value}
      </p>
      <p className="text-[0.6rem] uppercase tracking-wider text-muted">{label}</p>
    </div>
  )
}

function EveningPanel() {
  const evening = useUiStore((s) => s.evening)
  if (!evening?.ledger) return null
  const l = evening.ledger
  return (
    <div>
      <p className="mt-1 text-center text-sm font-semibold text-gold">Day {l.day} — closing the books</p>
      <div className="mt-2 rounded-xl border border-brown bg-bg-card p-3 text-sm">
        <LedgerRow label={`Revenue (${l.served} cups)`} value={l.revenue} />
        <LedgerRow label="Ingredients used" value={-l.cogs} />
        <LedgerRow label="Spoiled stock" value={-l.waste} />
        <div className="my-1 border-t border-brown/60" />
        <LedgerRow label="Day profit" value={l.profit} bold />
        <p className="mt-2 text-xs text-muted">
          Cash spent on supplies this morning: {rupees(l.purchases)} · Cash now: {rupees(evening.cash)}
        </p>
        {l.lostTotal > 0 ? (
          <p className="mt-1 text-xs text-red">
            {l.lostTotal} walked away — {l.lost.price} price, {l.lost.stock} sold out, {l.lost.patience} wait,{' '}
            {l.lost.full} full queue
          </p>
        ) : null}
      </div>
      {evening.soldLines.length > 0 ? (
        <p className="mt-2 text-center text-xs text-muted">
          {evening.soldLines.map((s) => `${s.emoji} ${s.name} ×${s.count}`).join(' · ')}
        </p>
      ) : null}
      {evening.topRegulars.length > 0 ? (
        <div className="mt-2 rounded-xl bg-bg-card p-2">
          <p className="text-center text-[0.65rem] uppercase tracking-widest text-muted">Your regulars</p>
          <div className="mt-1 flex justify-center gap-4 text-center text-xs">
            {evening.topRegulars.map((r) => (
              <div key={r.name}>
                <p className="font-semibold text-cream">{r.name}</p>
                <p className="text-muted">{r.occupation}</p>
                <p className="text-gold">♥ {r.loyalty}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <p className="mt-2 text-center text-xs text-green">+{l.xpGained} XP</p>
      <button
        type="button"
        className="mt-3 min-h-13 w-full rounded-xl bg-gold text-base font-bold text-black"
        onClick={() => gameController.dispatch({ type: 'CloseDay' })}
      >
        🌙 Sleep — next morning
      </button>
    </div>
  )
}

function LedgerRow({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? 'font-bold' : ''}`}>
      <span className={bold ? 'text-cream' : 'text-muted'}>{label}</span>
      <span className={value >= 0 ? 'text-green' : 'text-red'}>{rupees(value)}</span>
    </div>
  )
}
