import { useEffect, useState } from 'react'
import type { IngredientId } from '../content/ingredients'
import type { RecipeId } from '../content/recipes'
import type { SupplierId } from '../content/suppliers'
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
  const questsOpen = useUiStore((s) => s.questsOpen)
  const pendingDecision = useUiStore((s) => s.planning?.pendingDecision ?? null)
  const offlineSummary = useUiStore((s) => s.offlineSummary)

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
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-lg border border-brown px-2 py-1 text-xs text-gold"
            onClick={() => gameController.toggleQuests(true)}
          >
            🎯 Quests
          </button>
          <div className="text-right">
            <p className="text-sm font-bold text-gold">{rupees(hud.cash)}</p>
            <p className="text-[0.65rem] text-muted">
              Lv {hud.level} · {hud.xp}/{hud.xpForNext} XP
            </p>
          </div>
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
      ) : !levelUp && pendingDecision ? (
        <DecisionModal decision={pendingDecision} />
      ) : null}
      {questsOpen ? <QuestsModal /> : null}
      {offlineSummary ? <OfflineSummaryModal summary={offlineSummary} /> : null}
    </div>
  )
}

function OfflineSummaryModal({
  summary,
}: {
  summary: { daysSimulated: number; totalProfit: number; totalServed: number }
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6">
      <div className="w-full max-w-xs rounded-2xl border border-gold bg-bg-surface p-6 text-center">
        <p className="text-3xl">🌙</p>
        <p className="mt-2 text-lg font-bold text-gold">While you were away</p>
        <p className="mt-2 text-sm text-cream">
          Your stall ran itself for {summary.daysSimulated} day{summary.daysSimulated > 1 ? 's' : ''}, serving{' '}
          {summary.totalServed} customers on the plan you left behind.
        </p>
        <p className={`mt-2 text-base font-semibold ${summary.totalProfit >= 0 ? 'text-green' : 'text-red'}`}>
          {rupees(summary.totalProfit)} net
        </p>
        <button
          type="button"
          className="mt-4 min-h-12 w-full rounded-xl bg-gold font-semibold text-black"
          onClick={() => gameController.dismissOfflineSummary()}
        >
          Continue
        </button>
      </div>
    </div>
  )
}

function DecisionModal({
  decision,
}: {
  decision: { title: string; icon: string; prompt: string; options: Array<{ label: string; description: string }> }
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-orange bg-bg-surface p-5">
        <p className="text-center text-3xl">{decision.icon}</p>
        <p className="mt-2 text-center text-lg font-bold text-gold">{decision.title}</p>
        <p className="mt-2 text-center text-sm text-cream">{decision.prompt}</p>
        <div className="mt-4 flex flex-col gap-2">
          {decision.options.map((opt, i) => (
            <button
              key={opt.label}
              type="button"
              className="min-h-14 rounded-xl border border-brown bg-bg-card px-3 py-2 text-left"
              onClick={() => gameController.dispatch({ type: 'ResolveDecision', optionIndex: i })}
            >
              <p className="text-sm font-semibold text-cream">{opt.label}</p>
              <p className="text-xs text-muted">{opt.description}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function QuestsModal() {
  const quests = useUiStore((s) => s.quests)
  const active = quests.filter((q) => !q.completed)
  const completed = quests.filter((q) => q.completed)
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center">
      <div className="max-h-[80dvh] w-full max-w-md overflow-y-auto scroll-thin rounded-t-2xl border border-brown bg-bg-surface p-4 sm:rounded-2xl">
        <div className="flex items-center justify-between">
          <p className="text-lg font-bold text-gold">Quests</p>
          <button
            type="button"
            className="min-h-10 min-w-10 rounded-lg border border-brown px-3 text-cream"
            onClick={() => gameController.toggleQuests(false)}
          >
            ✕
          </button>
        </div>
        <div className="mt-3 space-y-2">
          {active.map((q) => (
            <div key={q.id} className="rounded-lg bg-bg-card px-3 py-2">
              <p className="text-sm font-semibold text-cream">{q.title}</p>
              <p className="text-xs text-muted">{q.description}</p>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                <div
                  className="h-full bg-gold"
                  style={{ width: `${Math.min(100, (q.progress / q.target) * 100)}%` }}
                />
              </div>
              <p className="mt-1 text-[0.65rem] text-muted">
                {Math.min(q.progress, q.target)}/{q.target} · ₹{q.rewardCash} + {q.rewardXp} XP
              </p>
            </div>
          ))}
          {completed.length > 0 ? (
            <>
              <p className="mt-3 text-xs uppercase tracking-widest text-muted">Completed</p>
              {completed.map((q) => (
                <div key={q.id} className="rounded-lg bg-bg-card/60 px-3 py-2 opacity-60">
                  <p className="text-sm font-semibold text-cream line-through">{q.title}</p>
                </div>
              ))}
            </>
          ) : null}
        </div>
      </div>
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
            <span className={y.profit >= 0 ? 'text-green' : 'text-red'}>{rupees(y.profit)}</span> · reputation{' '}
            {Math.round(y.reputation)}
          </p>
        ) : (
          <p className="mt-2 text-center text-xs text-muted">
            Your first morning. Buy milk, set prices, open up!
          </p>
        )}
      </div>

      {planning.supplierOffers.length > 0 ? (
        <div className="mt-3 space-y-2">
          {planning.supplierOffers.map((offer) => (
            <div key={offer.supplierId} className="rounded-xl border border-gold/60 bg-bg-card p-3">
              <p className="text-sm font-semibold text-gold">
                {offer.emoji} {offer.name} offers a deal
              </p>
              <p className="mt-1 text-xs text-muted">
                {offer.discountPct}% off {offer.ingredientName} for {offer.durationDays} days — commit to buying at
                least {offer.dailyMinPacks} pack{offer.dailyMinPacks > 1 ? 's' : ''}/day, or the deal breaks.
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  className="min-h-10 flex-1 rounded-lg bg-gold text-sm font-semibold text-black"
                  onClick={() =>
                    gameController.dispatch({
                      type: 'RespondSupplierDeal',
                      supplierId: offer.supplierId as SupplierId,
                      accept: true,
                    })
                  }
                >
                  Accept
                </button>
                <button
                  type="button"
                  className="min-h-10 flex-1 rounded-lg border border-brown text-sm text-cream"
                  onClick={() =>
                    gameController.dispatch({
                      type: 'RespondSupplierDeal',
                      supplierId: offer.supplierId as SupplierId,
                      accept: false,
                    })
                  }
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {planning.stallUpgrade ? (
        <div className="mt-3 rounded-xl border border-brown bg-bg-card p-3">
          <p className="text-sm font-semibold text-gold">🏗️ Upgrade to a fixed stall</p>
          <p className="mt-1 text-xs text-muted">
            More seats, and you can finally hire help. Needs {planning.stallUpgrade.unlockServed} customers served
            ({planning.stallUpgrade.servedSoFar}/{planning.stallUpgrade.unlockServed}) and {rupees(planning.stallUpgrade.cost)}.
          </p>
          <button
            type="button"
            className="mt-2 min-h-11 w-full rounded-lg bg-orange text-sm font-semibold text-white disabled:opacity-40"
            disabled={!planning.stallUpgrade.eligible}
            onClick={() => gameController.dispatch({ type: 'UpgradeToStall' })}
          >
            Upgrade for {rupees(planning.stallUpgrade.cost)}
          </button>
        </div>
      ) : null}

      <SectionTitle>Equipment</SectionTitle>
      <div className="rounded-lg bg-bg-card px-3 py-2">
        <div className="flex items-center justify-between text-sm">
          <span>Kettle condition</span>
          <span className={planning.equipment.condition < 35 ? 'text-red' : 'text-cream'}>
            {planning.equipment.condition}%
          </span>
        </div>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/40">
          <div
            className={`h-full ${planning.equipment.condition < 35 ? 'bg-red' : 'bg-green'}`}
            style={{ width: `${planning.equipment.condition}%` }}
          />
        </div>
        <button
          type="button"
          className="mt-2 min-h-10 w-full rounded-lg border border-brown text-sm text-cream disabled:opacity-40"
          disabled={!planning.equipment.canRepair}
          onClick={() => gameController.dispatch({ type: 'RepairEquipment' })}
        >
          Repair for {rupees(planning.equipment.repairCost)}
        </button>
      </div>

      {planning.tier >= 1 ? (
        <>
          <SectionTitle>Staff</SectionTitle>
          {planning.staff.hired.length > 0 ? (
            planning.staff.hired.map((s) => (
              <div key={s.id} className="rounded-lg bg-bg-card px-3 py-2">
                <p className="text-sm font-semibold text-cream">
                  {s.name} <span className="text-xs font-normal text-muted">({s.traits.join(', ')})</span>
                </p>
                <p className="mt-1 text-xs text-muted">
                  Skill {s.skill} · Speed {s.speed} · Wage {rupees(s.wage)}/day
                </p>
                <div className="mt-1 flex gap-3 text-xs">
                  <span className={s.mood < 30 ? 'text-red' : 'text-green'}>Mood {Math.round(s.mood)}</span>
                  <span className={s.fatigue > 70 ? 'text-red' : 'text-muted'}>Fatigue {Math.round(s.fatigue)}</span>
                </div>
              </div>
            ))
          ) : planning.staff.candidates.length > 0 ? (
            <div className="space-y-1.5">
              {planning.staff.candidates.map((c) => (
                <div key={c.id} className="flex items-center gap-2 rounded-lg bg-bg-card px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-cream">
                      {c.name} <span className="text-xs font-normal text-muted">({c.traits.join(', ')})</span>
                    </p>
                    <p className="text-xs text-muted">
                      Skill {c.skill} · Speed {c.speed} · Wage {rupees(c.wage)}/day
                    </p>
                  </div>
                  <button
                    type="button"
                    className="min-h-10 rounded-lg bg-gold px-3 text-sm font-semibold text-black"
                    onClick={() => gameController.dispatch({ type: 'HireStaff', candidateId: c.id })}
                  >
                    Hire
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <button
              type="button"
              className="min-h-11 w-full rounded-lg border border-brown text-sm text-cream disabled:opacity-40"
              disabled={!planning.staff.canHire}
              onClick={() => gameController.dispatch({ type: 'RefreshCandidates' })}
            >
              See who's looking for work
            </button>
          )}
        </>
      ) : null}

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
                {ing.dealDiscountPct > 0 ? <span className="text-green"> · deal −{ing.dealDiscountPct}%</span> : null}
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
              {r.enabled && r.missing.length > 0 ? (
                <p className="text-xs font-semibold text-red">⚠️ can't brew — no {r.missing.join(', ')}</p>
              ) : r.enabled ? (
                <p className="text-xs text-muted">stock for ~{r.brewableCups} cups</p>
              ) : null}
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

      <OpenShopButton canBrewAny={planning.canBrewAny} />
    </div>
  )
}

/**
 * When the pantry can't brew a single cup of anything on the menu, opening
 * guarantees a day of walk-aways — require a deliberate second tap so a new
 * player can't stumble into a "broken-looking" day (found in playtesting).
 */
function OpenShopButton({ canBrewAny }: { canBrewAny: boolean }) {
  const [confirming, setConfirming] = useState(false)

  if (canBrewAny) {
    return (
      <button
        type="button"
        className="mt-4 min-h-13 w-full rounded-xl bg-orange text-base font-bold text-white"
        onClick={() => gameController.dispatch({ type: 'OpenShop' })}
      >
        ☀️ Open the cart
      </button>
    )
  }
  return (
    <div className="mt-4">
      <p className="mb-2 text-center text-xs font-semibold text-red">
        ⚠️ You can't brew a single cup — every chai needs milk. Buy supplies first!
      </p>
      <button
        type="button"
        className={`min-h-13 w-full rounded-xl text-base font-bold ${
          confirming ? 'bg-red text-white' : 'border border-brown text-muted'
        }`}
        onClick={() => {
          if (confirming) {
            gameController.dispatch({ type: 'OpenShop' })
            setConfirming(false)
          } else {
            setConfirming(true)
          }
        }}
      >
        {confirming ? 'Tap again to open with an empty kettle' : 'Open anyway'}
      </button>
    </div>
  )
}

function ServicePanel() {
  const service = useUiStore((s) => s.service)
  const speed = useUiStore((s) => s.speed)
  const activity = useUiStore((s) => s.activity)
  if (!service) return null
  return (
    <div>
      <div className="grid grid-cols-4 gap-2 text-center">
        <Stat label="Served" value={String(service.served)} />
        <Stat label="Lost" value={String(service.lostTotal)} tone={service.lostTotal > 0 ? 'bad' : undefined} />
        <Stat label="Revenue" value={rupees(service.revenue)} tone="good" />
        <Stat label="In queue" value={String(service.queueLength)} />
      </div>
      {service.jammed ? (
        <p className="mt-2 text-center text-xs font-semibold text-red">⚡ Kettle jammed — service stalled!</p>
      ) : service.equipmentCondition < 35 ? (
        <p className="mt-2 text-center text-xs text-orange">⚠️ Kettle condition low ({service.equipmentCondition}%)</p>
      ) : null}
      <p className="mt-2 text-center text-sm text-cream">
        {service.nowServing ? (
          <>
            🫖 Brewing {service.nowServing.recipeEmoji} for{' '}
            <span className="font-semibold text-gold">{service.nowServing.name}</span>…
          </>
        ) : (
          <span className="text-muted">Kettle's hot — waiting for the next customer…</span>
        )}
      </p>
      {activity.length > 0 ? (
        <div className="mt-2 space-y-0.5">
          {activity.map((a) => (
            <p key={a.id} className={`text-center text-xs ${a.tone === 'good' ? 'text-green' : 'text-red'}`}>
              {a.text}
            </p>
          ))}
        </div>
      ) : null}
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
        {service.visitorsArrived}/{service.visitorsPlanned} of today's likely visitors have come by
        {service.staffed ? ' · staff on the counter' : ''}.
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

      {/* Operating result: how the business performed. */}
      <div className="mt-2 rounded-xl border border-brown bg-bg-card p-3 text-sm">
        <p className="mb-1 text-[0.65rem] uppercase tracking-widest text-muted">Operating result</p>
        <LedgerRow label={`Revenue (${l.served} cups)`} value={l.revenue} />
        <LedgerRow label="Ingredients used" value={-l.cogs} />
        <LedgerRow label="Spoiled stock" value={-l.waste} />
        {l.wages > 0 ? <LedgerRow label="Staff wages" value={-l.wages} /> : null}
        <div className="my-1 border-t border-brown/60" />
        <LedgerRow label="Day profit" value={l.profit} bold />
        {l.lostTotal > 0 ? (
          <p className="mt-1 text-xs text-red">
            {l.lostTotal} walked away — {l.lost.price} price, {l.lost.stock} sold out, {l.lost.patience} wait,{' '}
            {l.lost.full} full queue{l.lost.mistake > 0 ? `, ${l.lost.mistake} mistakes` : ''}
          </p>
        ) : null}
        <p className="mt-1 text-xs text-muted">Reputation {Math.round(l.reputation)}</p>
      </div>

      {/* Cash book: every rupee that moved, reconciled to the HUD balance. */}
      <div className="mt-2 rounded-xl border border-brown bg-bg-card p-3 text-sm">
        <p className="mb-1 text-[0.65rem] uppercase tracking-widest text-muted">Cash book</p>
        <LedgerRow label="Started the day with" value={l.cashStart} neutral />
        {l.purchases > 0 ? <LedgerRow label="Supplies bought" value={-l.purchases} /> : null}
        {l.repairs > 0 ? <LedgerRow label="Kettle repairs" value={-l.repairs} /> : null}
        {l.upgradeSpend > 0 ? <LedgerRow label="Stall upgrade" value={-l.upgradeSpend} /> : null}
        {l.decisionsNet !== 0 ? <LedgerRow label="Morning dilemma" value={l.decisionsNet} /> : null}
        <LedgerRow label="Chai sales" value={l.revenue} />
        {l.wages > 0 ? <LedgerRow label="Staff wages" value={-l.wages} /> : null}
        {l.rewards > 0 ? <LedgerRow label="Quest & story rewards" value={l.rewards} /> : null}
        <div className="my-1 border-t border-brown/60" />
        <LedgerRow label="Tonight's balance" value={l.cashEnd} bold neutral />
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

function LedgerRow({
  label,
  value,
  bold,
  neutral,
}: {
  label: string
  value: number
  bold?: boolean
  /** Balances aren't gains or losses — render them plain, not green/red. */
  neutral?: boolean
}) {
  return (
    <div className={`flex justify-between ${bold ? 'font-bold' : ''}`}>
      <span className={bold ? 'text-cream' : 'text-muted'}>{label}</span>
      <span className={neutral ? 'text-gold' : value >= 0 ? 'text-green' : 'text-red'}>
        {rupees(value)}
      </span>
    </div>
  )
}
