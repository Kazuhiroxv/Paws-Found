import { formatMonthShort } from '@/utils/date'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'

/**
 * A trend as a line (Admin Control Center, 2026-11-18): one series, drawn in
 * SVG — no chart library for a single line. The same figures follow as a
 * table for screen readers, and a period with nothing in it says so instead
 * of drawing a flat line along the floor.
 *
 * @param {Object} props
 * @param {{ bucket: string, value: number }[]} props.points
 * @param {'day'|'month'} props.bucket
 * @param {string} props.caption   What the figures are, for the table.
 * @param {string} props.empty     Said when every value is zero.
 * @param {'light'|'dark'} [props.tone]  Drawn on ivory/seafoam, or on deep teal.
 */
export function LineTrend({ points, bucket, caption, empty, tone = 'light', className }) {
  const label = (key) => (bucket === 'day' ? String(Number(key.slice(8))) : formatMonthShort(key))
  const total = points.reduce((sum, point) => sum + point.value, 0)
  const dark = tone === 'dark'

  if (points.length === 0 || total === 0) {
    return <p className={cn('py-8 text-center text-sm', dark ? 'text-seafoam' : 'text-fg-muted', className)}>{empty}</p>
  }

  const W = 600
  const H = 180
  const pad = { l: 8, r: 8, t: 10, b: 6 }
  const max = Math.max(1, ...points.map((point) => point.value))
  const top = Math.ceil(max / 5) * 5 || 5
  const x = (i) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (points.length - 1))
  const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / top)
  const line = points.map((point, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(point.value).toFixed(1)}`).join(' ')
  const area = `${line} L${x(points.length - 1).toFixed(1)} ${H - pad.b} L${x(0).toFixed(1)} ${H - pad.b} Z`
  const every = Math.max(1, Math.ceil(points.length / 7))
  const inkText = dark ? 'text-seafoam/90' : 'text-fg-muted'

  // Labels are HTML over the drawing, so they stay readable at any width.
  const pct = (value, of) => `${(100 * value) / of}%`

  return (
    <div className={className}>
      <div className="relative pl-7">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-40 w-full sm:h-44" aria-hidden="true">
          {[0, 0.5, 1].map((f) => (
            <line key={f} x1={0} x2={W} y1={y(top * f)} y2={y(top * f)} className={dark ? 'stroke-seafoam/15' : 'stroke-border'} strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          <path d={area} className={dark ? 'fill-seafoam/15' : 'fill-seafoam'} />
          <path d={line} fill="none" className={dark ? 'stroke-seafoam' : 'stroke-brand'} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {points.map((point, i) => (
          <span
            key={point.bucket}
            aria-hidden="true"
            className={cn('absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2', dark ? 'border-seafoam bg-brand-deep' : 'border-brand bg-panel')}
            style={{ left: `calc(1.75rem + (100% - 1.75rem) * ${x(i) / W})`, top: pct(y(point.value), H) }}
          />
        ))}
        {[0, 0.5, 1].map((f) => (
          <span key={f} aria-hidden="true" className={cn('absolute left-0 w-6 -translate-y-1/2 text-right text-xs tabular-nums', inkText)} style={{ top: pct(y(top * f), H) }}>
            {Math.round(top * f)}
          </span>
        ))}
      </div>
      <div aria-hidden="true" className="relative mt-1 ml-7 h-4">
        {points.map((point, i) =>
          i % every === 0 || i === points.length - 1 ? (
            <span key={point.bucket} className={cn('absolute -translate-x-1/2 text-xs whitespace-nowrap', inkText)} style={{ left: pct(x(i), W) }}>
              {label(point.bucket)}
            </span>
          ) : null,
        )}
      </div>
      <div className="sr-only">
        <table>
          <caption>{caption}</caption>
          <tbody>
            {points.map((point) => (
              <tr key={point.bucket}>
                <th scope="row">{label(point.bucket)}</th>
                <td>{point.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/**
 * Two shares of one whole as a ring, e.g. lost and found reports. The legend
 * carries the words, counts and percentages; the ring only repeats them.
 *
 * @param {{ key: string, label: string, value: number, className: string, dot: string }[]} props.parts
 */
export function ShareDonut({ parts, centre, centreLabel, empty }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  if (total === 0) return <p className="py-8 text-center text-sm text-fg-muted">{empty}</p>

  const r = 52
  const c = 2 * Math.PI * r
  // Where each part starts on the ring: the lengths of the parts before it.
  const lengths = parts.map((part) => (part.value / total) * c)
  const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((sum, value) => sum + value, 0))

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 140 140" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="70" cy="70" r={r} fill="none" className="stroke-surface-muted" strokeWidth="18" />
          {parts.map((part, i) => (
            <circle key={part.key} cx="70" cy="70" r={r} fill="none" className={part.className} strokeWidth="18"
              strokeDasharray={`${lengths[i]} ${c - lengths[i]}`} strokeDashoffset={-starts[i]} />
          ))}
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-extrabold text-fg tabular-nums">{centre ?? total}</span>
          <span className="text-xs text-fg-muted">{centreLabel}</span>
        </span>
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-2">
            <span aria-hidden="true" className={cn('size-2.5 rounded-full', part.dot)} />
            <span className="font-semibold text-fg">{part.label}</span>
            <span className="text-fg-muted tabular-nums">
              {t('admin.charts.share', { percent: Math.round((100 * part.value) / total), count: part.value })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
