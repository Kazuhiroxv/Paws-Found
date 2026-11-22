import { useCallback, useState } from 'react'
import { useAutoAnimate } from '@formkit/auto-animate/react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronDown, ChevronUp, MapPin, PawPrint, Printer, Search } from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { Button, LoadingSkeleton, Select } from '@/components/ui'
import { ReportTypeBadge } from '@/components/ReportTypeBadge'
import { PrintReportList } from '@/components/PrintReportList'
import {
  MATCH_STATUSES,
  MATCH_STATUSES_AWAITING_STAFF,
  MATCH_STATUS_LABELS,
  REPORT_STATUSES,
  REPORT_STATUS_LABELS,
  REPORT_STATUS_ORDER,
  REPORT_TYPES,
  speciesLabel,
} from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { matchService, petService } from '@/services'
import { formatDate, formatRelativeTime } from '@/utils/date'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'
import { describeFilters } from '@/utils/filterDescriptions'
import { StaffEmpty, StaffHeader } from './StaffHeader'

/**
 * Status tabs: the four real report statuses (and All), not an invented
 * "New / Pending Review" — reports waiting for publication have their own
 * queue, New reports.
 */
const TABS = [
  { id: 'all', get label() { return t('staff.reports.all') } },
  ...REPORT_STATUS_ORDER.map((status) => ({ id: status, get label() { return REPORT_STATUS_LABELS[status] } })),
]

/** Where a report's open pairing stands, and whose move it is (Operations Desk). */
const MATCH_STATES = ['none', 'reporters', 'coordinator']

async function loadQueue() {
  const [reports, matches] = await Promise.all([petService.getReports(), matchService.getMatches()])
  return { reports, matches }
}

/**
 * Open cases (Operations Desk, 2026-11-16): the case library. Every published
 * report, Active first, each with ONE case state — its open pairing's stage
 * where it has one, otherwise its status — and whose move that is. A row
 * opens the case.
 *
 * Search and filters narrow the list already loaded (the API's 50-per-request
 * page): name, breed, colour, city or the report number; Lost/Found; kind of
 * animal; where its pairing stands.
 */
export function StaffReportsPage() {
  const [caseList] = useAutoAnimate()
  // The desk's search arrives as ?q=: searched across every status, so a
  // result is never hidden behind the Active tab.
  const [searchParams] = useSearchParams()
  const searched = searchParams.get('q') ?? ''
  const [tab, setTab] = useState(searched ? 'all' : REPORT_STATUSES.ACTIVE)
  // Most recently touched first — where a coordinator picks up from.
  const [sort, setSort] = useState({ key: 'updated', direction: 'desc' })
  const { data, error, isLoading } = useAsync(loadQueue)
  const [filters, setFilters] = useState({ text: searched, type: '', species: '', match: '' })
  // A new search from the top bar while this page is open replaces the text.
  const [lastSearched, setLastSearched] = useState(searched)
  if (searched !== lastSearched) {
    setLastSearched(searched)
    setFilters((current) => ({ ...current, text: searched }))
    if (searched) setTab('all')
  }
  const navigate = useNavigate()
  // Print / Save as PDF (Correction 7): the list exactly as it is narrowed.
  const [printRows, setPrintRows] = useState(null)
  const endPrint = useCallback(() => setPrintRows(null), [])

  const toggleSort = (key) =>
    setSort((current) =>
      current.key === key ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' },
    )

  const openCount = data
    ? data.reports.filter((report) => [REPORT_STATUSES.ACTIVE, REPORT_STATUSES.POSSIBLE_MATCH].includes(report.status)).length
    : 0

  const header = (
    <StaffHeader
      title={t('staff.reports.title')}
      workload={data && t('staff.reports.workload', { count: openCount, total: data.reports.length })}
    />
  )

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <LoadingSkeleton lines={6} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <p role="alert" className="text-sm text-danger">
          {t('staff.reports.failed', { message: errorText(error) })}
        </p>
      </div>
    )
  }

  const { reports, matches } = data

  // A report's open pairing: one waiting on a coordinator before one waiting
  // on the reporters.
  const openPairOf = (reportId) => {
    const open = matches.filter(
      (match) =>
        (match.lostReportId === reportId || match.foundReportId === reportId) &&
        [...MATCH_STATUSES_AWAITING_STAFF, MATCH_STATUSES.SUGGESTED].includes(match.status),
    )
    return open.find((match) => MATCH_STATUSES_AWAITING_STAFF.includes(match.status)) ?? open[0] ?? null
  }
  const matchStateOf = (report) => {
    const pair = openPairOf(report.id)
    if (!pair) return 'none'
    return MATCH_STATUSES_AWAITING_STAFF.includes(pair.status) ? 'coordinator' : 'reporters'
  }

  const needle = filters.text.trim().toLowerCase()
  // "12" or "#12": that report's number.
  const reportNumber = /^#?\d+$/.test(needle) ? needle.replace('#', '') : null
  const matchesFilters = (report) =>
    (!filters.type || report.reportType === filters.type) &&
    (!filters.species || report.species === filters.species) &&
    (!filters.match || matchStateOf(report) === filters.match) &&
    (!needle ||
      (reportNumber !== null && String(report.id) === reportNumber) ||
      [report.petName, report.breed, speciesLabel(report.species), report.primaryColor, report.secondaryColor, report.location.city, report.location.label]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(needle)))
  const filtered = reports.filter(matchesFilters)
  const isFiltering = Boolean(needle || filters.type || filters.species || filters.match)
  const speciesOptions = [...new Set(reports.map((report) => report.species))].map((value) => ({
    value,
    label: speciesLabel(value),
  }))

  // Counts follow the filters, so a tab never promises rows it will not show.
  const countFor = (id) => (id === 'all' ? filtered.length : filtered.filter((report) => report.status === id).length)
  const visible = tab === 'all' ? filtered : filtered.filter((report) => report.status === tab)

  const sortValues = {
    report: (report) => (report.petName ?? speciesLabel(report.species)).toLowerCase(),
    location: (report) => report.location.city.toLowerCase(),
    state: (report) => REPORT_STATUS_ORDER.indexOf(report.status) * 3 + MATCH_STATES.indexOf(matchStateOf(report)),
    updated: (report) => report.updatedAt,
  }
  const readValue = sortValues[sort.key]
  const sorted = [...visible].sort((a, b) => {
    const left = readValue(a)
    const right = readValue(b)
    if (left === right) return 0
    return (left < right ? -1 : 1) * (sort.direction === 'asc' ? 1 : -1)
  })
  const headerProps = { sort, onSort: toggleSort }
  const caseState = (report) => describeCase(report, openPairOf(report.id))

  return (
    <div className="flex flex-col gap-5">
      {header}

      {/* Search first and widest; the filters beside it; print at the end. */}
      <div className="flex flex-col gap-3 rounded-[1.5rem] bg-seafoam p-3 sm:p-4">
        <div className="grid gap-2.5 lg:grid-cols-[minmax(15rem,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.15fr)_auto]">
          <label className="relative">
            <span className="sr-only">{t('staff.desk.searchLabel')}</span>
            <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-fg-muted" aria-hidden="true" />
            <input
              type="search"
              value={filters.text}
              onChange={(event) => setFilters((f) => ({ ...f, text: event.target.value }))}
              placeholder={t('staff.reports.placeholder')}
              className="h-11 w-full rounded-pill border border-border-strong bg-panel pr-4 pl-10 text-sm text-fg placeholder:text-fg-muted"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:contents">
            <Select
              label={t('print.type')}
              hideLabel
              value={filters.type}
              onChange={(event) => setFilters((f) => ({ ...f, type: event.target.value }))}
              options={[
                { value: '', label: t('home.lostAndFound') },
                { value: REPORT_TYPES.LOST, label: t('staff.reports.lostOnly') },
                { value: REPORT_TYPES.FOUND, label: t('staff.reports.foundOnly') },
              ]}
            />
            <Select
              label={t('filters.species')}
              hideLabel
              value={filters.species}
              onChange={(event) => setFilters((f) => ({ ...f, species: event.target.value }))}
              options={[{ value: '', label: t('filters.anySpecies') }, ...speciesOptions]}
            />
            <Select
              label={t('staff.reports.matchFilter')}
              hideLabel
              value={filters.match}
              onChange={(event) => setFilters((f) => ({ ...f, match: event.target.value }))}
              options={[
                { value: '', label: t('staff.reports.anyPairing') },
                ...MATCH_STATES.map((value) => ({ value, label: t(`staff.reports.pairing.${value}`) })),
              ]}
            />
          </div>
          <Button
            variant="secondary"
            onClick={() => setPrintRows(sorted)}
            disabled={sorted.length === 0}
            data-print-trigger=""
            className="h-11 justify-self-start rounded-pill"
          >
            <Printer size={16} aria-hidden="true" />
            {t('print.button')}
          </Button>
        </div>

        {/* Status: one line that scrolls sideways on a phone. */}
        <div className="-mx-3 flex gap-1 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0" role="tablist" aria-label={t('filters.status')}>
          {TABS.map((item) => {
            const isCurrent = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                onClick={() => setTab(item.id)}
                className={cn(
                  'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-pill px-3.5 text-sm whitespace-nowrap transition-colors',
                  isCurrent ? 'bg-brand-deep font-bold text-fg-inverted' : 'text-fg hover:bg-panel/70',
                )}
              >
                {item.label}
                <span className={cn('text-xs font-bold tabular-nums', isCurrent ? 'text-seafoam' : 'text-fg-muted')}>{countFor(item.id)}</span>
              </button>
            )
          })}
        </div>
      </div>

      {printRows && (
        <PrintReportList
          title={t('print.staffTitle')}
          filters={[
            tab !== 'all' && t('ui.chips.status', { value: REPORT_STATUS_LABELS[tab] }),
            ...describeFilters({ text: filters.text.trim(), reportType: filters.type, species: filters.species }),
          ].filter(Boolean)}
          reports={printRows}
          onDone={endPrint}
        />
      )}

      {visible.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <StaffEmpty
            icon={PawPrint}
            title={isFiltering ? t('staff.reports.noMatch') : t('staff.reports.empty')}
            body={isFiltering ? t('staff.reports.noMatchBody') : t('staff.reports.emptyBody')}
          />
          {isFiltering && (
            <Button variant="secondary" className="rounded-pill" onClick={() => setFilters({ text: '', type: '', species: '', match: '' })}>
              {t('staff.reports.clear')}
            </Button>
          )}
        </div>
      ) : (
        <>
          {/* Below a laptop: one compact photographic row per case. */}
          <ul ref={caseList} className="flex flex-col divide-y divide-border overflow-hidden rounded-[1.5rem] bg-panel shadow-card ring-1 ring-black/5 lg:hidden">
            {sorted.map((report) => (
              <CaseRow key={report.id} report={report} state={caseState(report)} />
            ))}
          </ul>

          {/* Laptops and wider: a table to scan and sort. The row opens the
              case; the name is its keyboard link. */}
          <div className="hidden overflow-hidden rounded-[1.5rem] bg-panel shadow-card ring-1 ring-black/5 lg:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t('staff.reports.title')}</caption>
              <thead className="border-b border-border bg-surface text-fg-muted">
                <tr>
                  <th scope="col" className="w-20 py-3 pl-5">
                    <span className="sr-only">{t('ui.photo')}</span>
                  </th>
                  <SortableHeader label={t('staff.reports.colReport')} sortKey="report" {...headerProps} />
                  <SortableHeader label={t('home.location')} sortKey="location" {...headerProps} />
                  <SortableHeader label={t('staff.reports.colState')} sortKey="state" {...headerProps} />
                  <SortableHeader label={t('staff.reports.colUpdated')} sortKey="updated" className="pr-5" {...headerProps} />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sorted.map((report) => {
                  const state = caseState(report)
                  return (
                    <tr
                      key={report.id}
                      onClick={(event) => {
                        if (event.target.closest('a')) return
                        navigate(`/pet/${report.id}`)
                      }}
                      className="cursor-pointer align-middle transition-colors hover:bg-surface has-[a:focus-visible]:bg-surface"
                    >
                      <td className="py-2.5 pl-5">
                        <Thumb report={report} className="h-12 w-16" />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <ReportTypeBadge reportType={report.reportType} size="sm" />
                          <Link to={`/pet/${report.id}`} className="font-bold text-fg hover:underline">
                            {reportName(report)}
                          </Link>
                          <span className="text-fg-muted tabular-nums">#{report.id}</span>
                        </div>
                        <p className="mt-0.5 text-fg-muted">
                          {[speciesLabel(report.species), report.breed].filter(Boolean).join(' · ')} ·{' '}
                          {t(report.reportType === REPORT_TYPES.FOUND ? 'matching.foundOn' : 'matching.lastSeenOn', { date: formatDate(report.incidentDate) })}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-fg">{report.location.city}</td>
                      <td className="px-3 py-2.5">
                        <CaseState state={state} />
                      </td>
                      <td className="py-2.5 pr-5 pl-3 whitespace-nowrap text-fg-muted">{formatRelativeTime(report.updatedAt)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

const STATE_DOTS = {
  coordinator: 'bg-accent',
  reporters: 'bg-brand',
  [REPORT_STATUSES.ACTIVE]: 'bg-brand',
  [REPORT_STATUSES.POSSIBLE_MATCH]: 'bg-accent',
  [REPORT_STATUSES.RETURNED]: 'bg-success',
  [REPORT_STATUSES.CLOSED]: 'bg-border-strong',
}

/** One primary state per case: the open pairing's stage if any, else the status. */
function describeCase(report, pair) {
  if (pair) {
    const stage =
      pair.status === MATCH_STATUSES.UNDER_REVIEW ? t('matching.moreInfoRequested') : MATCH_STATUS_LABELS[pair.status]
    const waitingOnStaff = MATCH_STATUSES_AWAITING_STAFF.includes(pair.status)
    return {
      dot: waitingOnStaff ? 'coordinator' : 'reporters',
      label: stage,
      detail: t(waitingOnStaff ? 'staff.reports.pairing.coordinator' : 'staff.reports.pairing.reporters'),
    }
  }
  // No pairing: the status says it all; a second line on every row was noise.
  return { dot: report.status, label: REPORT_STATUS_LABELS[report.status], detail: null }
}

function CaseState({ state }) {
  return (
    <span className="flex items-start gap-2">
      <span aria-hidden="true" className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', STATE_DOTS[state.dot])} />
      <span>
        <span className="block font-semibold text-fg">{state.label}</span>
        {state.detail && <span className="block text-fg-muted">{state.detail}</span>}
      </span>
    </span>
  )
}

/** A case as one compact photographic row, for narrower screens. */
function CaseRow({ report, state }) {
  return (
    <li className="relative flex gap-3 p-3 has-[a:focus-visible]:bg-surface">
      <Thumb report={report} className="size-18 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <ReportTypeBadge reportType={report.reportType} size="sm" />
          <Link to={`/pet/${report.id}`} className="text-base font-bold text-fg after:absolute after:inset-0 focus-visible:outline-none">
            {reportName(report)}
          </Link>
        </div>
        <p className="flex items-center gap-1 text-fg-muted">
          <MapPin size={13} className="shrink-0" aria-hidden="true" />
          {report.location.city} · {formatRelativeTime(report.updatedAt)}
        </p>
        <CaseState state={state} />
      </div>
    </li>
  )
}

function Thumb({ report, className }) {
  const photo = report.photos.find((item) => item.isPrimary) ?? report.photos[0]
  return (
    <img
      src={photo?.url ?? photoPlaceholder}
      alt=""
      loading="lazy"
      className={cn('rounded-[0.75rem] bg-surface-muted object-cover object-[50%_35%]', className)}
    />
  )
}

function reportName(report) {
  return report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })
}

/**
 * One sortable column header. `aria-sort` tells a screen reader which column
 * the table is ordered by, and in which direction.
 */
function SortableHeader({ label, sortKey, sort, onSort, className }) {
  const isActive = sort.key === sortKey
  const Arrow = sort.direction === 'asc' ? ChevronUp : ChevronDown

  return (
    <th
      scope="col"
      aria-sort={isActive ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('px-3 py-3 font-semibold', className)}
    >
      <button type="button" onClick={() => onSort(sortKey)} className={cn('inline-flex items-center gap-1 hover:text-fg', isActive && 'text-fg')}>
        {label}
        {isActive && <Arrow size={14} aria-hidden="true" />}
      </button>
    </th>
  )
}
