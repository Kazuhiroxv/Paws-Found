import { Check } from 'lucide-react'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'
import { STEP_ICONS } from './stepIcons'


/**
 * The reporting journey (Guided Journey, 2026-11-16): one dotted Paws&Found
 * route with a stop per step. It is the page's one recurring graphic; the
 * fields themselves stay plain.
 *
 * From 768px: every stop with its icon and name, the current one in the
 * report's colour (amber for lost, teal for found), the passed ones filled.
 * Below: "Step 2 of 6 · The pet" and a short route of dots, so a phone never
 * shows numbers without meaning. An ordered list, so a screen reader hears
 * the position from the structure; `aria-current="step"` marks where you are.
 */
export function JourneyRoute({ steps, currentIndex, lost }) {
  const current = steps[currentIndex]

  return (
    <nav aria-label={t('reportForm.progress')}>
      {/* Phone: one line, and the route as dots. */}
      <div className="flex items-center justify-between gap-3 md:hidden" aria-hidden="true">
        <p className="text-sm font-semibold text-fg">
          {t('reportForm.journey.stepLine', { step: currentIndex + 1, total: steps.length, name: current.label })}
        </p>
        <span className="flex items-center gap-1">
          {steps.map((step, index) => (
            <span
              key={step.id}
              className={cn(
                'rounded-full',
                index === currentIndex ? cn('h-2.5 w-6', lost ? 'bg-accent' : 'bg-brand') : 'size-2',
                index < currentIndex && 'bg-brand',
                index > currentIndex && 'bg-border-strong',
              )}
            />
          ))}
        </span>
      </div>

      <ol className="sr-only md:not-sr-only md:flex md:items-start">
        {steps.map((step, index) => {
          const Icon = STEP_ICONS[step.id] ?? Check
          const isCurrent = index === currentIndex
          const isDone = index < currentIndex
          return (
            <li key={step.id} className="relative flex flex-1 flex-col items-center gap-2 text-center">
              {/* The dotted route between this stop and the next. */}
              {index < steps.length - 1 && (
                <span aria-hidden="true" className="absolute top-6 left-[calc(50%+1.85rem)] w-[calc(100%-3.7rem)]">
                  <span className="absolute inset-x-0 top-0 border-t-2 border-dashed border-brand/30" />
                  {/* Bold pass: the passed stretch fills in solid as you move on. */}
                  <span
                    className="absolute inset-x-0 -top-px h-[3px] origin-left rounded-pill bg-brand transition-transform duration-500 ease-out motion-reduce:transition-none"
                    style={{ transform: `scaleX(${isDone ? 1 : 0})` }}
                  />
                </span>
              )}
              <span
                aria-current={isCurrent ? 'step' : undefined}
                className={cn(
                  'relative flex size-12 items-center justify-center rounded-full transition-colors',
                  isCurrent && cn('text-fg-inverted shadow-raised ring-4', lost ? 'bg-accent text-fg ring-accent-soft' : 'bg-brand ring-brand-soft'),
                  isDone && 'bg-brand text-fg-inverted',
                  !isCurrent && !isDone && 'bg-panel text-brand ring-1 ring-brand/25',
                )}
              >
                {isCurrent && <span aria-hidden="true" className={cn('arrival-pulse absolute inset-0 rounded-full', lost ? 'bg-accent' : 'bg-brand')} />}
                <span className="sr-only">{t('reportForm.stepOfSr', { step: index + 1, total: steps.length })}</span>
                {isDone ? <Check size={20} strokeWidth={2.6} aria-hidden="true" className="relative" /> : <Icon size={21} aria-hidden="true" className="relative" />}
              </span>
              <span
                className={cn(
                  'rounded-pill px-3 py-0.5 text-sm',
                  isCurrent ? cn('font-bold', lost ? 'bg-accent-soft text-lost' : 'bg-brand-soft text-brand-hover') : 'font-semibold text-brand-hover/80',
                )}
              >
                {step.label}
              </span>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
