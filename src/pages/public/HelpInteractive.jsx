import { useState } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'

/**
 * Help's hands-on pieces (bold pass, 29 Nov 2026). Nothing here is saved or
 * sent anywhere: they are explanations you can touch.
 */

/**
 * The matching weights, exactly as api/matching.php has them (MATCH_WEIGHTS,
 * MATCH_MIN_SCORE). Species and location must agree before anything else is
 * compared, so with either switched off nothing is suggested.
 */
const SIGNALS = [
  { key: 'species', weight: 25, required: true, color: 'bg-brand-deep' },
  { key: 'location', weight: 20, required: true, color: 'bg-brand' },
  { key: 'breed', weight: 15, color: 'bg-accent' },
  { key: 'color', weight: 15, color: 'bg-accent-hover' },
  { key: 'size', weight: 10, color: 'bg-lost' },
  { key: 'date', weight: 10, color: 'bg-seafoam-strong' },
  { key: 'characteristics', weight: 5, color: 'bg-fg-muted' },
]
const THRESHOLD = 65
const START = { species: true, location: true, breed: false, color: false, size: true, date: false, characteristics: false }

/** Switch signals on and off and watch a possible-match score build. */
export function ScoreBuilder() {
  const [on, setOn] = useState(START)
  const gated = !on.species || !on.location
  const total = SIGNALS.reduce((sum, signal) => sum + (on[signal.key] ? signal.weight : 0), 0)
  const suggested = !gated && total >= THRESHOLD
  const toggle = (key) => setOn((current) => ({ ...current, [key]: !current[key] }))

  return (
    <div className="soft-enter overflow-hidden rounded-environment bg-panel shadow-raised ring-1 ring-black/5" style={{ '--i': 2 }}>
      <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
        <div>
          <h3 className="text-xl font-extrabold tracking-tight text-brand-deep sm:text-2xl">{t('help.score.title')}</h3>
          <p className="mt-1 text-fg">{t('help.score.lead')}</p>
          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label={t('help.score.signalsLabel')}>
            {SIGNALS.map((signal) => (
              <button
                key={signal.key}
                type="button"
                aria-pressed={on[signal.key]}
                onClick={() => toggle(signal.key)}
                className={cn(
                  'inline-flex min-h-11 items-center gap-2 rounded-pill border-2 px-3.5 text-sm font-bold transition duration-200 motion-safe:active:scale-95',
                  on[signal.key] ? 'border-brand-deep bg-brand-deep text-fg-inverted' : 'border-border-strong bg-panel text-fg hover:border-brand',
                )}
              >
                <span aria-hidden="true" className={cn('flex size-5 items-center justify-center rounded-full', on[signal.key] ? 'bg-white/20' : 'bg-surface-muted')}>
                  {on[signal.key] && <Check size={13} strokeWidth={3} />}
                </span>
                {t(`help.score.signals.${signal.key}`)}
                <span className={cn('tabular-nums', on[signal.key] ? 'text-accent' : 'text-fg-muted')}>+{signal.weight}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setOn(START)} className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-brand-hover underline-offset-4 hover:underline">
            <RotateCcw size={14} aria-hidden="true" />
            {t('help.score.reset')}
          </button>
        </div>

        <div className="flex flex-col justify-center gap-4">
          <div className="flex items-end justify-between gap-3">
            <p className="text-[4rem] leading-none font-extrabold tracking-tight tabular-nums text-brand-deep sm:text-[5rem]">
              {gated ? '–' : total}
              <span className="ml-1 text-xl font-bold text-fg-muted">/ 100</span>
            </p>
            <p
              aria-live="polite"
              className={cn(
                'rounded-pill px-3.5 py-1.5 text-sm font-extrabold transition-colors duration-300',
                suggested ? 'bg-found-soft text-found' : gated ? 'bg-surface-muted text-fg-muted' : 'bg-accent-soft text-lost',
              )}
            >
              {suggested ? t('help.score.suggested') : gated ? t('help.score.gated') : t('help.score.below')}
            </p>
          </div>

          {/* The bar: one segment per signal, with the threshold marked. */}
          <div aria-hidden="true" className="relative pt-7">
            <span className="absolute top-0 -translate-x-1/2 text-xs font-bold text-fg-muted" style={{ left: `${THRESHOLD}%` }}>
              {t('help.score.threshold', { value: THRESHOLD })}
            </span>
            <span className="absolute top-5 bottom-0 z-10 w-0.5 -translate-x-1/2 bg-fg" style={{ left: `${THRESHOLD}%` }} />
            <div className={cn('flex h-6 overflow-hidden rounded-pill bg-surface-muted transition-opacity duration-300', gated && 'opacity-40')}>
              {SIGNALS.map((signal) => (
                <span
                  key={signal.key}
                  className={cn('h-full transition-[width] duration-500 ease-out motion-reduce:transition-none', signal.color)}
                  style={{ width: on[signal.key] ? `${signal.weight}%` : '0%' }}
                />
              ))}
            </div>
          </div>
          <p className="text-sm text-fg">{gated ? t('help.score.gatedBody') : t('help.score.body')}</p>
          <p className="text-xs text-fg-muted">{t('help.score.note')}</p>
        </div>
      </div>
    </div>
  )
}

/**
 * "Before you meet": the four safety rules as a checklist with a progress
 * ring. Ticks live only on this page; nothing is recorded.
 */
export function SafetyChecklist({ rules }) {
  const [done, setDone] = useState(() => new Set())
  const count = done.size
  const complete = count === rules.length
  const r = 30
  const c = 2 * Math.PI * r
  const toggle = (key) =>
    setDone((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  return (
    <div>
      <div className="mt-6 flex items-center gap-4">
        <div className="relative size-20 shrink-0" aria-hidden="true">
          <svg viewBox="0 0 72 72" className="size-full -rotate-90">
            <circle cx="36" cy="36" r={r} fill="none" strokeWidth="6" className="stroke-white/15" />
            <circle
              cx="36" cy="36" r={r} fill="none" strokeWidth="6" strokeLinecap="round"
              className={cn('transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none', complete ? 'stroke-found-soft' : 'stroke-accent')}
              strokeDasharray={c} strokeDashoffset={c * (1 - count / rules.length)}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-lg font-extrabold tabular-nums">
            {count}/{rules.length}
          </span>
        </div>
        <p aria-live="polite" className={cn('font-bold transition-colors', complete ? 'text-found-soft' : 'text-seafoam')}>
          {complete ? t('help.safety.ready') : t('help.safety.progress', { count, total: rules.length })}
        </p>
      </div>
      <ul className="mt-5 flex flex-col gap-3">
        {rules.map((key, index) => {
          const checked = done.has(key)
          return (
            <li key={key} className="soft-enter" style={{ '--i': index + 2 }}>
              <label
                className={cn(
                  'flex cursor-pointer gap-4 rounded-card p-4 ring-1 transition duration-300 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent',
                  checked ? 'bg-white/12 ring-accent/60' : 'bg-white/5 ring-white/10 hover:bg-white/10',
                )}
              >
                <input type="checkbox" checked={checked} onChange={() => toggle(key)} className="peer sr-only" />
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition duration-300',
                    checked ? 'scale-110 border-accent bg-accent text-fg' : 'border-seafoam/60',
                  )}
                >
                  {checked && <Check size={16} strokeWidth={3} />}
                </span>
                <span>
                  <span className={cn('block text-lg font-bold transition-opacity', checked && 'opacity-80')}>{t(`help.safety.rules.${key}`)}</span>
                  <span className="block text-seafoam">{t(`help.safety.rules.${key}Body`)}</span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
