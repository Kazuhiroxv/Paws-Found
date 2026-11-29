import { Check } from 'lucide-react'
import { REPORT_STATUSES, REPORT_TYPES } from '@/constants'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'

/**
 * "Where this case is": the report's place on the way home, as a short
 * vertical tracker (the order-tracking pattern — done, now, not yet).
 *
 * Read only from the report's own case status; nothing is inferred beyond
 * it. Shown for a published report only, so the first stop ("reported and
 * reviewed") is always done. A finished case leaves out the match stop — its
 * status does not say whether a match was ever checked — and a closed case
 * ends at "Closed", so the tracker never claims a step or a reunion that did
 * not happen.
 *
 * Each stop says its state in words for a screen reader; colour and the tick
 * only repeat it.
 *
 * Down the page on a phone; across from sm, where there is the width for it.
 *
 * @param {Object} props
 * @param {Object} props.report  The report as the detail page has it.
 * @param {string} [props.className]
 */
export function CaseProgress({ report, className }) {
  const isFound = report.reportType === REPORT_TYPES.FOUND
  const status = report.status
  const closed = status === REPORT_STATUSES.CLOSED

  const finished = status === REPORT_STATUSES.RETURNED || closed
  const stops = [
    { key: 'reported' },
    { key: isFound ? 'waitingOwner' : 'searching' },
    ...(finished ? [] : [{ key: 'checking' }]),
    { key: closed ? 'closed' : 'returned' },
  ]
  // Which stop the case is at now; a finished case is at its last stop.
  const current = finished ? stops.length - 1 : status === REPORT_STATUSES.POSSIBLE_MATCH ? 2 : 1

  return (
    <div className={className}>
      <h3 className="text-sm font-semibold text-fg-muted">{t('detail.progress.title')}</h3>
      <ol className="mt-3 flex flex-col sm:grid sm:grid-flow-col sm:auto-cols-fr sm:gap-3">
        {stops.map((stop, index) => {
          const state = index < current || (finished && index === current) ? 'done' : index === current ? 'current' : 'upcoming'
          const last = index === stops.length - 1
          return (
            <li key={stop.key} className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-3 pb-4 last:pb-0 sm:flex sm:flex-col sm:gap-2 sm:pb-0">
              {!last && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute top-6 bottom-0 left-[0.69rem] w-0.5 sm:top-[0.69rem] sm:right-[-0.75rem] sm:bottom-auto sm:left-7 sm:h-0.5 sm:w-auto',
                    index < current ? 'progress-fill bg-brand' : 'bg-border',
                  )}
                />
              )}
              <span
                aria-hidden="true"
                className={cn(
                  'relative flex size-6 items-center justify-center rounded-full',
                  state === 'done' && 'bg-brand text-fg-inverted',
                  state === 'current' && 'bg-accent ring-4 ring-accent-soft',
                  state === 'upcoming' && 'bg-panel ring-2 ring-border-strong',
                )}
              >
                {state === 'done' && <Check size={14} strokeWidth={3} />}
                {state === 'current' && (
                  <>
                    <span className="arrival-pulse absolute inset-0 rounded-full bg-accent" />
                    <span className="relative size-2 rounded-full bg-fg" />
                  </>
                )}
              </span>
              <p className={cn('pt-0.5 text-[0.95rem] leading-snug sm:pt-0', state === 'upcoming' ? 'text-fg-muted' : 'font-semibold text-fg')}>
                {t(`detail.progress.${stop.key}`)}
                <span className="sr-only">
                  {' — '}
                  {t(`detail.progress.${state}`)}
                </span>
                {state === 'current' && (
                  <span aria-hidden="true" className="ml-2 rounded-pill bg-accent-soft px-2 py-0.5 align-middle text-xs font-bold text-lost">
                    {t('detail.progress.current')}
                  </span>
                )}
              </p>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
