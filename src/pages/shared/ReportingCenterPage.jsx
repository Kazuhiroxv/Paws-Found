import { Children, useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Activity, BarChart3, CalendarClock, CheckCircle2, ClipboardCheck, Download, FileWarning, Heart, Hourglass, Printer,
  ShieldAlert, TrendingUp, UserPlus,
} from 'lucide-react'
import { Button, Card, CardBody, CardHeader, Input, LoadingSkeleton, Select } from '@/components/ui'
import { PageHeader } from '@/components/PageHeader'
import { StatTile } from '@/components/StatTile'
import { BreakdownBars } from '@/components/BreakdownBars'
import { TrendChart } from '@/components/TrendChart'
import { AskPawsData } from '@/components/AskPawsData'
import { useAiMode } from '@/hooks/useAiMode'
import { CAPABILITIES, ROLES } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { analyticsService } from '@/services'
import { can } from '@/utils/permissions'
import { formatDate, formatDateTime } from '@/utils/date'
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
      <PageHeader
        icon={BarChart3}
        eyebrow={t(`shell.workspace.${workspace}`)}
        title={t('analytics.title')}
        description={t('analytics.description')}
        breadcrumb={[{ label: t(`shell.workspace.${workspace}`), to: `/${workspace}` }, { label: t('analytics.title') }]}
      />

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

      {aiMode !== 'off' && <AskPawsData />}

      <Card className="print:hidden">
        <CardBody className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
          <div role="tablist" aria-label={t('analytics.sectionsLabel')} className="flex flex-wrap gap-2">
            {sections.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={key === section}
                onClick={() => set({ section: key })}
                className={
                  key === section
                    ? 'rounded-pill bg-brand px-3 py-1.5 text-sm font-semibold text-fg-inverted'
                    : 'rounded-pill border border-border px-3 py-1.5 text-sm text-fg hover:border-border-strong'
                }
              >
                {t(`analytics.sections.${key}`)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => window.print()} disabled={!data}>
              <Printer size={14} aria-hidden="true" />
              {t('analytics.print')}
            </Button>
            <Button as="a" variant="secondary" size="sm" href={ready ? analyticsService.exportUrl(section, range) : undefined}
              aria-disabled={!ready}>
              <Download size={14} aria-hidden="true" />
              {t('analytics.exportCsv')}
            </Button>
          </div>
        </CardBody>
      </Card>

      {!ready && <p className="text-sm text-fg-muted">{t('analytics.chooseDates')}</p>}
      {isLoading && <LoadingSkeleton lines={6} />}
      {error && (
        <p role="alert" className="text-sm text-danger">{t('analytics.failed', { message: errorText(error) })}</p>
      )}
      {data && !isLoading && (
        <>
          <p className="text-sm text-fg-muted" aria-live="polite">
            {t('analytics.showing', { from: formatDate(data.range.from), to: formatDate(data.range.to), days: data.range.days })}
          </p>
          {/* The section the data is for, not the tab: for one render after a
              tab change the previous section's data is still here. */}
          <SectionBody section={data.section} data={data} />
          <Definitions definitions={data.definitions} />
        </>
      )}
    </div>
  )
}

function SectionBody({ section, data }) {
  if (section === 'overview') return <Overview data={data} />
  if (section === 'recovery') return <Recovery data={data} />
  if (section === 'operations') return <Operations data={data} />
  if (section === 'quality') return <Quality data={data} />
  return <Security data={data} />
}

/** A tile with the change against the previous period when there is one. */
function Metric({ icon, label, metric, suffix = '', emphasis = false }) {
  const change = analyticsService.changeFrom(metric)
  return (
    <div className="flex flex-col gap-1">
      <StatTile icon={icon} label={label} value={shown(metric?.value, suffix)} emphasis={emphasis} />
      {change !== null && (
        <span className="px-1 text-xs text-fg-muted">
          {t('analytics.vsPrevious', { change: change > 0 ? `+${change}` : `${change}`, previous: metric.previous })}
        </span>
      )}
    </div>
  )
}

/** Rows without a lone tile: three across for 3 or 6 tiles, four across otherwise (V2 Phase 4E). */
function Tiles({ children }) {
  const count = Children.toArray(children).filter(Boolean).length
  const columns = count % 3 === 0 && count % 4 !== 0 ? 'md:grid-cols-3' : 'md:grid-cols-4'
  return <div className={`grid grid-cols-2 gap-3 ${columns}`}>{children}</div>
}

function Panel({ title, children }) {
  return (
    <Card className="break-inside-avoid">
      <CardHeader titleAs="h2" title={title} />
      <CardBody>{children}</CardBody>
    </Card>
  )
}

function Overview({ data }) {
  const m = data.metrics
  return (
    <div className="flex flex-col gap-6">
      <Tiles>
        <Metric icon={FileWarning} label={t('analytics.m.filed_lost')} metric={m.filed_lost} />
        <Metric icon={TrendingUp} label={t('analytics.m.filed_found')} metric={m.filed_found} />
        <Metric icon={Heart} label={t('analytics.m.reunited')} metric={m.reunited} emphasis />
        <Metric icon={CheckCircle2} label={t('analytics.m.recovery_rate')} metric={m.recovery_rate} suffix="%" />
        <Metric icon={Hourglass} label={t('analytics.m.median_days_to_return')} metric={m.median_days_to_return} />
        <Metric icon={ClipboardCheck} label={t('analytics.m.pending_review_now')} metric={m.pending_review_now} />
        <Metric icon={Activity} label={t('analytics.m.active_now')} metric={m.active_now} />
        <Metric icon={UserPlus} label={t('analytics.m.new_accounts')} metric={m.new_accounts} />
      </Tiles>
      <Panel title={t('analytics.trendFiled')}>
        <TrendChart
          points={data.trend}
          series={[{ key: 'lost', label: t('chart.lost'), className: 'bg-lost' },
            { key: 'found', label: t('chart.found'), className: 'bg-found' }]}
          bucket={data.range.bucket}
        />
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={t('analytics.species')}>
          <BreakdownBars rows={data.species.map((row) => ({ key: row.species, label: row.label, value: row.count, barClassName: 'bg-brand' }))} />
        </Panel>
        <Panel title={t('analytics.statusNow')}>
          <BreakdownBars rows={data.status_now.map((row) => ({ key: row.status, label: t(`labels.caseStatus.${row.status}`), value: row.count, barClassName: 'bg-brand' }))} />
        </Panel>
      </div>
    </div>
  )
}

function Recovery({ data }) {
  const m = data.metrics
  return (
    <div className="flex flex-col gap-6">
      <Tiles>
        <Metric icon={CheckCircle2} label={t('analytics.m.recovery_rate')} metric={m.recovery_rate} suffix="%" emphasis />
        <Metric icon={Heart} label={t('analytics.m.reunited')} metric={m.reunited} />
        <Metric icon={Hourglass} label={t('analytics.m.median_days_to_return')} metric={m.median_days_to_return} />
        <Metric icon={ClipboardCheck} label={t('analytics.m.confirmed_matches')} metric={m.confirmed_matches} />
      </Tiles>
      <p className="text-sm text-fg-muted">
        {t('analytics.rateBasis', { numerator: m.recovery_rate.numerator, denominator: m.recovery_rate.denominator })}
      </p>
      <Panel title={t('analytics.trendReturned')}>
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

function Operations({ data }) {
  const m = data.metrics
  const hours = (value) => (value === null || value === undefined ? '—' : t('analytics.hours', { count: value }))
  return (
    <div className="flex flex-col gap-6">
      <Tiles>
        <Metric icon={ClipboardCheck} label={t('analytics.m.pending_review_now')} metric={m.pending_review_now} emphasis />
        <Metric icon={CalendarClock} label={t('analytics.m.pending_revisions_now')} metric={m.pending_revisions_now} />
        <Metric icon={Hourglass} label={t('analytics.m.median_review_hours')} metric={m.median_review_hours} />
        <Metric icon={Heart} label={t('analytics.m.pairings_suggested')} metric={m.pairings_suggested} />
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
        <Metric icon={FileWarning} label={t('analytics.m.filed')} metric={m.filed} />
        <Metric icon={ShieldAlert} label={t('analytics.m.first_review_rejection_rate')} metric={m.first_review_rejection_rate} suffix="%" />
        <Metric icon={CalendarClock} label={t('analytics.m.reports_revised')} metric={m.reports_revised} />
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
        <Metric icon={ShieldAlert} label={t('analytics.m.failed_sign_ins')} metric={m.failed_sign_ins} />
        <Metric icon={ShieldAlert} label={t('analytics.m.accounts_locked')} metric={m.accounts_locked} />
        <Metric icon={Hourglass} label={t('analytics.m.rate_limited_now')} metric={m.rate_limited_now} />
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
