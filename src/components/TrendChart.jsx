import { cn } from '@/utils/cn'
import { formatMonthShort } from '@/utils/date'
import { t } from '@/i18n'

/**
 * Counts over time, by day or by month, one or two series side by side
 * (V2 Phase 2, Reporting Center). Plain elements, like MonthlyReportsChart:
 * a member can explain every part of it, and it prints.
 *
 * Bars are scaled to the largest single value. Up to about a dozen labels are
 * shown so a 60-day range stays readable on a phone; every value is in the
 * screen-reader table below.
 *
 * @param {Object} props
 * @param {{bucket: string}[]} props.points  Each point has a value per series key.
 * @param {{key: string, label: string, className: string}[]} props.series
 * @param {'day'|'month'} props.bucket
 */
export function TrendChart({ points, series, bucket }) {
  const peak = Math.max(1, ...points.flatMap((point) => series.map((s) => point[s.key] ?? 0)))
  const every = Math.max(1, Math.ceil(points.length / 12))
  const label = (key) => (bucket === 'day' ? String(Number(key.slice(8))) : formatMonthShort(key))
  const total = points.reduce((sum, point) => sum + series.reduce((s, item) => s + (point[item.key] ?? 0), 0), 0)
  // Nothing in the range: say so (Admin Control Center), not an empty axis.
  if (total === 0) return <p className="py-10 text-center text-sm text-fg-muted">{t('analytics.emptyRange')}</p>

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted">
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn('size-2.5 rounded-xs', s.className)} />
            {s.label}
          </span>
        ))}
        <span>{t('analytics.totalInRange', { count: total })}</span>
      </div>
      <div aria-hidden="true" className="flex h-36 items-end gap-px border-b border-border sm:gap-1">
        {points.map((point) => (
          <div key={point.bucket} className="flex h-full flex-1 items-end justify-center gap-px">
            {series.map((s) => (
              <span
                key={s.key}
                className={cn('block w-full max-w-4 rounded-t-xs', s.className)}
                style={{ height: `${((point[s.key] ?? 0) / peak) * 100}%` }}
              />
            ))}
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="flex gap-px sm:gap-1">
        {points.map((point, index) => (
          <span key={point.bucket} className="flex-1 text-center text-[10px] text-fg-muted">
            {index % every === 0 ? label(point.bucket) : ''}
          </span>
        ))}
      </div>
      <div className="sr-only">
        <table>
          <caption>{t('analytics.trendCaption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('analytics.col.period')}</th>
              {series.map((s) => <th key={s.key} scope="col">{s.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.bucket}>
                <th scope="row">{point.bucket}</th>
                {series.map((s) => <td key={s.key}>{point[s.key] ?? 0}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
