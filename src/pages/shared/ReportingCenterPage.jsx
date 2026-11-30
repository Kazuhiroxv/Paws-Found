import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Printer } from 'lucide-react'
import { Button, Input, LoadingSkeleton, Select } from '@/components/ui'
import { BreakdownBars } from '@/components/BreakdownBars'
import { ShareDonut } from '@/components/LineTrend'
import { TrendChart } from '@/components/TrendChart'
import { AskPawsData } from '@/components/AskPawsData'
import { PlacesMap } from '@/components/LazyMaps'
import { useAiMode } from '@/hooks/useAiMode'
import { CAPABILITIES, ROLES } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { analyticsService } from '@/services'
import { can } from '@/utils/permissions'
import { formatDate, formatDateTime } from '@/utils/date'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'

const SECTIONS = ['overview', 'recovery', 'operations', 'quality', 'security']

/** A number as a person reads it: a dash when there is nothing to show. */
const shown = (value, suffix = '') => (value === null || value === undefined ? '—' : `${value}${suffix}`)

/**
 * Reporting & Analytics Center (V2 Phase 2), for Pet Coordinators and
 * administrators. One page and one engine: the report packs (daily, weekly,
 * monthly, yearly, custom) only choose the range and the section shown first.
 *
 * Every number comes from api/analytics.php with its definition; the page
 * shows each definition under its section and prints them too. Security
 * figures are offered only to a level that has view_security_logs; the server
 * refuses them otherwise.
 *
 * The range, pack and section live in the address, so a report can be
 * bookmarked or shared with a colleague who has the same access.
 *
 * @param {Object} props
 * @param {Object} props.user  The signed-in account.
 */
export function ReportingCenterPage({ user }) {
  const [params, setParams] = useSearchParams()
  const pack = params.get('pack') ?? 'monthly'
  const preset = analyticsService.PACKS[pack] ?? analyticsService.PACKS.monthly
  const range = {
    range: params.get('range') ?? preset.range,
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
  }
  const canSecurity = can(user, CAPABILITIES.VIEW_SECURITY_LOGS)
  const sections = SECTIONS.filter((s) => s !== 'security' || canSecurity)
  const section = sections.includes(params.get('section')) ? params.get('section') : preset.section
  const [draft, setDraft] = useState({ from: range.from, to: range.to })

  const set = (changes) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === '') next.delete(key)
      else next.set(key, value)
    }
    setParams(next, { replace: true })
  }

  const ready = range.range !== 'custom' || (range.from && range.to)
  const load = useCallback(
    () => (ready ? analyticsService.getSection(section, range) : Promise.resolve(null)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [section, range.range, range.from, range.to, ready],
  )
  const { data, error, isLoading } = useAsync(load)

  const workspace = user?.role === ROLES.ADMIN ? 'admin' : 'staff'
  const aiMode = useAiMode()

  return (
    <div className="flex flex-col gap-6" data-reporting-center>
      {/* Admin Control Center (2026-11-18): one header — the title, what the
          page is for, and the period showing — and no icon tile. */}
      <header className="relative isolate flex flex-col gap-1.5">
        <title>{`${t('analytics.title')} · Paws&Found`}</title>
        <svg aria-hidden="true" viewBox="0 0 700 200" preserveAspectRatio="none" className="pointer-events-none absolute -top-16 right-0 -z-10 hidden h-40 w-[50%] md:block print:hidden">
          <path d="M40 200C160 120 250 110 350 140S560 80 700 50V200Z" className="fill-seafoam/80" />
          <path d="M250 200C350 150 440 150 530 165S650 140 700 128V200Z" className="fill-seafoam-strong/60" />
        </svg>
        <p className="text-sm font-semibold text-brand-hover">{t(`shell.workspace.${workspace}`)}</p>
        <h1 className="text-[2rem] leading-tight font-extrabold tracking-[-0.02em] text-brand-deep sm:text-[2.6rem]">{t('analytics.title')}</h1>
        <p className="max-w-3xl text-fg">{t('analytics.description')}</p>
      </header>

      {/* Only in print: what this page is, for which dates, made when. */}
      <div className="hidden print:block">
        <p className="text-sm">
          {t('analytics.printHeader', {
            section: t(`analytics.sections.${section}`),
            from: data ? formatDate(data.range.from) : '',
            to: data ? formatDate(data.range.to) : '',
            generated: data ? formatDateTime(data.generated_at) : '',
          })}
        </p>
      </div>

      {/* One control band: what to show, for when, and how to take it away. */}
      <section aria-label={t('analytics.controls')} className="flex flex-col gap-4 rounded-[1.5rem] bg-seafoam p-4 shadow-card sm:p-5 print:hidden">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,13rem))_1fr] lg:items-end">
            <Select
              label={t('analytics.pack')}
              value={pack}
              onChange={(event) => {
                const next = analyticsService.PACKS[event.target.value]
                set({ pack: event.target.value, range: next.range, section: next.section })
              }}
              options={Object.keys(analyticsService.PACKS).map((key) => ({ value: key, label: t(`analytics.packs.${key}`) }))}
            />
            <Select
              label={t('analytics.range')}
              value={range.range}
              onChange={(event) => set({ range: event.target.value })}
              options={analyticsService.RANGES.map((key) => ({ value: key, label: t(`analytics.ranges.${key}`) }))}
            />
            {range.range === 'custom' && (
              <>
                <Input type="date" label={t('analytics.from')} value={draft.from}
                  onChange={(event) => setDraft({ ...draft, from: event.target.value })} />
                <Input type="date" label={t('analytics.to')} value={draft.to}
                  onChange={(event) => setDraft({ ...draft, to: event.target.value })} />
              </>
            )}
          </div>
          {range.range === 'custom' && (
            <div>
              <Button size="sm" onClick={() => set({ from: draft.from, to: draft.to })}
                disabled={!draft.from || !draft.to}>
                {t('analytics.apply')}
              </Button>
            </div>
          )}
          <div className="flex flex-col gap-3 border-t border-brand/15 pt-3 md:flex-row md:items-center md:justify-between">
          <div role="tablist" aria-label={t('analytics.sectionsLabel')} className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0">
            {sections.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={key === section}
                onClick={() => set({ section: key })}
                className={cn(
                  'min-h-10 shrink-0 rounded-pill px-4 text-sm whitespace-nowrap transition-colors',
                  key === section ? 'bg-brand-deep font-bold text-fg-inverted' : 'text-fg hover:bg-panel/70',
                )}
              >
                {t(`analytics.sections.${key}`)}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button variant="secondary" size="sm" className="rounded-pill" onClick={() => window.print()} disabled={!data}>
              <Printer size={14} aria-hidden="true" />
              {t('analytics.print')}
            </Button>
            <Button as="a" variant="secondary" size="sm" className="rounded-pill" href={ready ? analyticsService.exportUrl(section, range) : undefined}
              aria-disabled={!ready}>
              <Download size={14} aria-hidden="true" />
              {t('analytics.exportCsv')}
            </Button>
          </div>
          </div>
      </section>

      {!ready && <p className="text-sm text-fg-muted">{t('analytics.chooseDates')}</p>}
      {isLoading && <LoadingSkeleton lines={6} />}
      {error && (
        <p role="alert" className="text-sm text-danger">{t('analytics.failed', { message: errorText(error) })}</p>
      )}
      {data && !isLoading && (
        <div className={cn('grid items-start gap-6', aiMode !== 'off' && '2xl:grid-cols-[minmax(0,1fr)_22rem]')}>
          <div className="flex min-w-0 flex-col gap-6">
            <p className="text-sm font-semibold text-fg" aria-live="polite">
              {t('analytics.showing', { from: formatDate(data.range.from), to: formatDate(data.range.to), days: data.range.days })}
            </p>
            {/* The section the data is for, not the tab: for one render after a
                tab change the previous section's data is still here. */}
            <SectionBody section={data.section} data={data} range={range} />
          </div>
          {/* Ask Paws Data beside the figures it reads, with its own period:
              the controls above do not apply to it. */}
          {aiMode !== 'off' && <AskPawsData />}
        </div>
      )}
      {data && !isLoading && <Definitions definitions={data.definitions} />}
      {!data && aiMode !== 'off' && <AskPawsData />}
    </div>
  )
}

function SectionBody({ section, data, range }) {
  if (section === 'overview') return <Overview data={data} />
  if (section === 'recovery') return <Recovery data={data} range={range} />
  if (section === 'operations') return <Operations data={data} />
  if (section === 'quality') return <Quality data={data} />
  return <Security data={data} />
}

/**
 * One figure in a section's summary strip: what it is, the value, and the
 * change against the period before when there is one. The first figure of a
 * strip leads (`lead`), so the strip has one point of entry.
 */
function Metric({ label, metric, suffix = '', lead = false }) {
  const change = analyticsService.changeFrom(metric)
  return (
    <div className={cn('flex flex-col justify-center gap-0.5 px-5 py-4', lead && 'bg-brand-deep text-fg-inverted')}>
      <dt className={cn('text-sm font-semibold', lead ? 'text-seafoam' : 'text-fg-muted')}>{label}</dt>
      <dd className={cn('leading-tight font-extrabold tabular-nums', lead ? 'text-[2.4rem]' : 'text-[1.7rem] text-fg')}>
        {shown(metric?.value, suffix)}
      </dd>
      {change !== null && (
        <dd className={cn('text-xs', lead ? 'text-seafoam' : 'text-fg-muted')}>
          {t('analytics.vsPrevious', { change: change > 0 ? `+${change}` : `${change}`, previous: metric.previous })}
        </dd>
      )}
    </div>
  )
}

/** The summary strip: one band, divided, the first figure leading. */
function Tiles({ children }) {
  return (
    <dl className="grid overflow-hidden rounded-[1.5rem] bg-panel shadow-card ring-1 ring-black/5 sm:grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none [&>*:not(:first-child)]:border-border max-lg:[&>*:not(:first-child)]:border-t lg:[&>*:not(:first-child)]:border-l">
      {children}
    </dl>
  )
}

/**
 * A titled analytical panel. `tone`: ivory for tables and breakdowns, seafoam
 * for the section's primary chart.
 */
function Panel({ title, children, tone = 'ivory', className }) {
  return (
    <section className={cn('break-inside-avoid rounded-[1.5rem] p-5 sm:p-6', tone === 'seafoam' ? 'bg-seafoam' : 'bg-panel shadow-card ring-1 ring-black/5', className)}>
      <h2 className="text-lg font-bold text-brand-deep">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Overview({ data }) {
  const m = data.metrics
  return (
    <div className="flex flex-col gap-6">
      <Tiles>
        <Metric lead label={t('analytics.m.filed_total')} metric={m.filed_total} />
        <Metric label={t('analytics.m.reunited')} metric={m.reunited} />
        <Metric label={t('analytics.m.recovery_rate')} metric={m.recovery_rate} suffix="%" />
        <Metric label={t('analytics.m.new_accounts')} metric={m.new_accounts} />
      </Tiles>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel tone="seafoam" title={t('analytics.trendFiled')}>
          <TrendChart
            points={data.trend}
            series={[{ key: 'lost', label: t('chart.lost'), className: 'bg-lost' },
              { key: 'found', label: t('chart.found'), className: 'bg-found' }]}
            bucket={data.range.bucket}
          />
        </Panel>
        <Panel title={t('analytics.lostVsFound')}>
          <ShareDonut
            parts={[
              { key: 'lost', label: t('chart.lost'), value: m.filed_lost.value, className: 'stroke-lost', dot: 'bg-lost' },
              { key: 'found', label: t('chart.found'), value: m.filed_found.value, className: 'stroke-found', dot: 'bg-found' },
            ]}
            centreLabel={t('analytics.filedInRange')}
            empty={t('analytics.noneFiled')}
          />
          <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-border pt-4 text-sm">
            {[['median_days_to_return', ''], ['pending_review_now', ''], ['active_now', '']].map(([key]) => (
              <div key={key}>
                <dt className="text-fg-muted">{t(`analytics.m.${key}`)}</dt>
                <dd className="text-xl font-extrabold text-fg tabular-nums">{shown(m[key]?.value)}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={t('analytics.species')}>
          {data.species.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('analytics.noneFiled')}</p>
          ) : (
            <BreakdownBars rows={data.species.map((row) => ({ key: row.species, label: row.label, value: row.count, barClassName: 'bg-brand' }))} />
          )}
        </Panel>
        <Panel title={t('analytics.statusNow')}>
          <BreakdownBars rows={data.status_now.map((row) => ({ key: row.status, label: t(`labels.caseStatus.${row.status}`), value: row.count, barClassName: 'bg-brand' }))} />
        </Panel>
      </div>
    </div>
  )
}

function Recovery({ data, range }) {
  const m = data.metrics
  return (
    <div className="flex flex-col gap-6">
      <Tiles>
        <Metric lead label={t('analytics.m.recovery_rate')} metric={m.recovery_rate} suffix="%" />
        <Metric label={t('analytics.m.reunited')} metric={m.reunited} />
        <Metric label={t('analytics.m.median_days_to_return')} metric={m.median_days_to_return} />
        <Metric label={t('analytics.m.confirmed_matches')} metric={m.confirmed_matches} />
      </Tiles>
      <p className="text-sm text-fg-muted">
        {t('analytics.rateBasis', { numerator: m.recovery_rate.numerator, denominator: m.recovery_rate.denominator })}
      </p>
      <Panel tone="seafoam" title={t('analytics.trendReturned')}>
        <TrendChart points={data.trend} series={[{ key: 'returned', label: t('analytics.m.reunited'), className: 'bg-found' }]}
          bucket={data.range.bucket} />
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={t('analytics.bySpecies')}>
          <SimpleTable
            columns={[t('analytics.col.species'), t('analytics.col.lostFiled'), t('analytics.col.returned'), t('analytics.col.rate')]}
            rows={data.by_species.map((row) => [row.label, row.denominator, row.numerator, shown(row.value, '%')])}
          />
        </Panel>
        <Panel title={t('analytics.aging')}>
          <BreakdownBars rows={data.aging_open.map((row) => ({ key: row.bucket, label: t('analytics.days', { range: row.bucket }), value: row.count, barClassName: 'bg-lost' }))} />
        </Panel>
      </div>
      <Panel title={t('analytics.byPlace')}>
        <PlacesPanelMap range={range} />
        <SimpleTable
          columns={[t('analytics.col.place'), t('analytics.col.filed'), t('analytics.col.returned')]}
          rows={data.by_place.map((row) => [
            row.city ? `${row.city}, ${row.province ?? ''}` : t('analytics.otherPlaces', { count: row.places }),
            row.filed, row.returned])}
        />
      </Panel>
    </div>
  )
}

/**
 * The by-city counts on a map, above the table that says the same in words.
 * Its own request, so the table never waits for the boundaries.
 */
function PlacesPanelMap({ range }) {
  // The page rebuilds `range` on every render; depend on its values, not the object.
  const { range: key, from, to } = range
  const load = useCallback(() => analyticsService.getPlacesMap({ range: key, from, to }), [key, from, to])
  const { data } = useAsync(load)
  if (!data) return null
  if (data.cities.length === 0) return <p className="mb-4 text-sm text-fg-muted">{t('analytics.map.none', { min: data.min_cell })}</p>
  return (
    <figure className="mb-5 flex flex-col gap-2">
      <PlacesMap cities={data.cities} />
      <figcaption className="text-sm text-fg-muted">
        {t('analytics.map.caption', { min: data.min_cell })}
        {data.not_shown.filed > 0 && ` ${t('analytics.map.notShown', { count: data.not_shown.filed })}`}
      </figcaption>
    </figure>
  )
}

function Operations({ data }) {
  const m = data.metrics
  const hours = (value) => (value === null || value === undefined ? '—' : t('analytics.hours', { count: value }))
  return (
    <div className="flex flex-col gap-6">
      <Tiles>
        <Metric lead label={t('analytics.m.pending_review_now')} metric={m.pending_review_now} />
        <Metric label={t('analytics.m.pending_revisions_now')} metric={m.pending_revisions_now} />
        <Metric label={t('analytics.m.median_review_hours')} metric={m.median_review_hours} />
        <Metric label={t('analytics.m.pairings_suggested')} metric={m.pairings_suggested} />
      </Tiles>
      <p className="text-sm text-fg-muted">
        {t('analytics.oldestWaits', { report: hours(m.pending_review_now.oldest_hours), revision: hours(m.pending_revisions_now.oldest_hours) })}
      </p>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={t('analytics.reviewDecisions')}>
          <SimpleTable columns={[t('analytics.col.decision'), t('analytics.col.count')]}
            rows={[...data.review_decisions.map((r) => [t(`analytics.decisions.${r.decision}`), r.count]),
              ...data.revision_decisions.map((r) => [t(`analytics.decisions.revision_${r.decision}`), r.count])]} />
        </Panel>
        <Panel title={t('analytics.moderation')}>
          <SimpleTable columns={[t('analytics.col.what'), t('analytics.col.count')]}
            rows={[[t('analytics.flagsOpened'), data.moderation.opened], [t('analytics.flagsResolved'), data.moderation.resolved],
              [t('analytics.flagsOpenNow'), data.moderation.open_now]]} />
        </Panel>
      </div>
      <Panel title={t('analytics.pairingsNow')}>
        <BreakdownBars rows={data.pairings_now.map((row) => ({ key: row.status, label: t(`labels.matchStatus.${row.status}`), value: row.count, barClassName: 'bg-brand' }))} />
      </Panel>
    </div>
  )
}

function Quality({ data }) {
  const m = data.metrics
  return (
    <div className="flex flex-col gap-6">
      <Tiles>
        <Metric lead label={t('analytics.m.filed')} metric={m.filed} />
        <Metric label={t('analytics.m.first_review_rejection_rate')} metric={m.first_review_rejection_rate} suffix="%" />
        <Metric label={t('analytics.m.reports_revised')} metric={m.reports_revised} />
      </Tiles>
      <Panel title={t('analytics.gaps')}>
        <SimpleTable columns={[t('analytics.col.check'), t('analytics.col.count'), t('analytics.col.share')]}
          rows={data.checks.map((row) => [t(`analytics.checks.${row.check}`), row.count, shown(row.percent, '%')])} />
      </Panel>
    </div>
  )
}

function Security({ data }) {
  const m = data.metrics
  return (
    <div className="flex flex-col gap-6">
      <Tiles>
        <Metric lead label={t('analytics.m.failed_sign_ins')} metric={m.failed_sign_ins} />
        <Metric label={t('analytics.m.accounts_locked')} metric={m.accounts_locked} />
        <Metric label={t('analytics.m.rate_limited_now')} metric={m.rate_limited_now} />
      </Tiles>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={t('analytics.events')}>
          <SimpleTable columns={[t('analytics.col.action'), t('analytics.col.outcome'), t('analytics.col.count')]}
            rows={data.events.map((row) => [row.action, row.outcome, row.count])} />
        </Panel>
        <Panel title={t('analytics.accounts')}>
          <SimpleTable columns={[t('analytics.col.role'), t('analytics.col.status'), t('analytics.col.count')]}
            rows={data.accounts.map((row) => [t(`labels.role.${row.role}`), t(`admin.state.account.${row.status}`), row.count])} />
        </Panel>
      </div>
    </div>
  )
}

function SimpleTable({ columns, rows }) {
  if (rows.length === 0) return <p className="text-sm text-fg-muted">{t('analytics.none')}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-xs text-fg-muted">
            {columns.map((column) => <th key={column} scope="col" className="py-1 pr-3 font-semibold">{column}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-border">
              {row.map((cell, i) => (
                <td key={i} className={i === 0 ? 'py-1.5 pr-3 text-fg' : 'py-1.5 pr-3 text-fg tabular-nums'}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Definitions({ definitions }) {
  const entries = useMemo(() => Object.entries(definitions ?? {}), [definitions])
  if (entries.length === 0) return null
  return (
    <details className="text-sm print:block" open>
      <summary className="cursor-pointer font-semibold text-fg print:hidden">{t('analytics.definitions')}</summary>
      <dl className="mt-2 flex flex-col gap-2">
        {entries.map(([key, text]) => (
          <div key={key}>
            <dt className="font-semibold text-fg">{t(`analytics.m.${key}`)}</dt>
            {/* Written by the server in English (Filipino definitions: manual-review item). */}
            <dd lang="en" className="text-fg-muted">{text}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
