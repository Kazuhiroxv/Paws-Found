import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, ClipboardCheck, Layers, Link2, MapPin, PencilLine, ShieldCheck } from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { Button, LoadingSkeleton } from '@/components/ui'
import { MatchStatusBadge, PairingName } from '@/components/MatchComparison'
import { ReportTypeBadge } from '@/components/ReportTypeBadge'
import { StatusBadge } from '@/components/StatusBadge'
import {
  MATCH_STATUSES,
  MATCH_STATUSES_AWAITING_STAFF,
  MATCH_STATUS_LABELS,
  REPORT_STATUSES,
  REPORT_TYPES,
  speciesLabel,
} from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { matchService, notificationService, petService, userService } from '@/services'
import { formatDate, formatRelativeTime, parseDateTime } from '@/utils/date'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'
import { repliesSinceQuestion } from './staffReplies'

/**
 * The Pet Coordinator's Operations Desk (2026-11-16).
 *
 * One question first: what is waiting on me, and what do I handle next? So
 * the page leads with the work only a coordinator can do — reports to
 * publish, changes to approve, pairings to verify, answers to read — oldest
 * first, each with its one action. What waits on somebody else (a question
 * not answered yet, a possible match the reporters have not acted on) is
 * counted in the queue summary, not presented as the coordinator's work.
 *
 * Every number and every "waiting since" comes from stored timestamps and
 * statuses; nothing here is estimated.
 */
async function loadDesk() {
  const staff = await userService.getCurrentUser()
  const [review, revisions, reports, matches, notifications] = await Promise.all([
    petService.getReportsForReview(),
    petService.getRevisionQueue(),
    petService.getReports(),
    matchService.getMatches(),
    notificationService.getNotifications(staff.id),
  ])

  // Published reports arrive in one list; a pairing's or a revision's report
  // is looked up there, and fetched only if the list did not have it.
  const byId = new Map(reports.map((report) => [report.id, report]))
  const wanted = new Set([
    ...matches.flatMap((match) => [match.lostReportId, match.foundReportId]),
    ...revisions.map((revision) => revision.reportId),
  ])
  const missing = [...wanted].filter((id) => !byId.has(id))
  const fetched = await Promise.all(missing.map((id) => petService.getReportById(id).catch(() => null)))
  for (const report of fetched) if (report) byId.set(report.id, report)

  const pairs = matches
    .map((match) => ({ match, lostReport: byId.get(match.lostReportId), foundReport: byId.get(match.foundReportId) }))
    .filter((pair) => pair.lostReport && pair.foundReport)
  const awaiting = pairs.filter((pair) => MATCH_STATUSES_AWAITING_STAFF.includes(pair.match.status))

  return {
    staff,
    review,
    revisions,
    reports,
    byId,
    pairs,
    awaiting,
    replies: repliesSinceQuestion(awaiting, notifications),
  }
}

const time = (value) => parseDateTime(value)?.getTime() ?? 0

function reportName(report) {
  return report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })
}

function photoOf(report) {
  const photo = report?.photos?.find((item) => item.isPrimary) ?? report?.photos?.[0]
  return photo?.url ?? null
}

/** The work only a coordinator can do, oldest first. */
function workItems({ review, revisions, byId, awaiting, replies }) {
  const items = []

  for (const report of review) {
    items.push({
      key: `publication-${report.id}`,
      kind: 'publication',
      photos: [photoOf(report)],
      name: reportName(report),
      body: t(report.reportType === REPORT_TYPES.FOUND ? 'staff.desk.body.publicationFound' : 'staff.desk.body.publicationLost'),
      city: report.location.city,
      since: report.updatedAt,
      to: `/staff/review/${report.id}`,
    })
  }

  for (const revision of revisions) {
    const report = byId.get(revision.reportId)
    items.push({
      key: `revision-${revision.revisionId}`,
      kind: 'revision',
      photos: [photoOf(report)],
      name: revision.petName ?? t('common.nameUnknown', { species: speciesLabel(revision.species) }),
      body:
        revision.openPairings > 0
          ? t('staff.review.pairingOpen')
          : revision.changedFields.length > 0
            ? t('staff.desk.body.revision', {
                fields: revision.changedFields.map((field) => t(`revision.fields.${field}`)).join(', '),
              })
            : t('staff.review.photosOnly'),
      city: report?.location.city,
      since: revision.updatedAt,
      to: `/staff/revisions/${revision.reportId}`,
    })
  }

  for (const { match, lostReport, foundReport } of awaiting) {
    const answers = replies[match.id] ?? []
    // A question still unanswered waits on a reporter, not on the desk.
    if (match.status === MATCH_STATUSES.UNDER_REVIEW && answers.length === 0) continue
    const answered = match.status === MATCH_STATUSES.UNDER_REVIEW
    const newest = [...answers].sort((a, b) => time(b.createdAt) - time(a.createdAt))[0]
    items.push({
      key: `match-${match.id}`,
      kind: answered ? 'answer' : 'verification',
      photos: [photoOf(lostReport), photoOf(foundReport)],
      pair: { lost: lostReport, found: foundReport },
      body: answered ? newest.title : t('staff.desk.body.verification'),
      bodyLang: answered ? 'en' : undefined,
      city: foundReport.location.city,
      since: answered ? newest.createdAt : match.updatedAt,
      to: `/staff/verification/${match.id}`,
    })
  }

  return items.sort((a, b) => time(a.since) - time(b.since))
}

export function StaffOverviewPage() {
  const { data, error, isLoading } = useAsync(loadDesk)

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <DeskHeader />
        <LoadingSkeleton lines={6} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <DeskHeader />
        <p role="alert" className="text-sm text-danger">
          {t('staff.overview.failed', { message: errorText(error) })}
        </p>
      </div>
    )
  }

  const items = workItems(data)
  const { pairs, awaiting, replies } = data
  const questionsOpen = awaiting.filter(
    ({ match }) => match.status === MATCH_STATUSES.UNDER_REVIEW && (replies[match.id] ?? []).length === 0,
  ).length
  const suggested = pairs.filter(({ match }) => match.status === MATCH_STATUSES.SUGGESTED).length
  const openReports = data.reports.filter((report) =>
    [REPORT_STATUSES.ACTIVE, REPORT_STATUSES.POSSIBLE_MATCH].includes(report.status),
  )

  return (
    <div className="settle-stagger flex flex-col gap-8">
      <DeskHeader items={items} />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
        <div className="settle-stagger flex min-w-0 flex-col gap-8">
          <WorkWaiting items={items} />
          <ActiveCases reports={openReports} pairs={pairs} />
        </div>

        <div className="settle-stagger flex min-w-0 flex-col gap-6">
          <Activity data={data} />
          <QueueSummary
            rows={[
              { key: 'review', to: '/staff/review', icon: ClipboardCheck, count: data.review.length, yours: true },
              { key: 'revisions', to: '/staff/revisions', icon: PencilLine, count: data.revisions.length, yours: true },
              { key: 'verification', to: '/staff/verification', icon: ShieldCheck, count: awaiting.length - questionsOpen, yours: true },
              { key: 'questions', to: '/staff/verification', icon: ShieldCheck, count: questionsOpen },
              { key: 'suggested', to: '/staff/matches', icon: Link2, count: suggested },
              { key: 'open', to: '/staff/reports', icon: Layers, count: openReports.length },
            ]}
          />
        </div>
      </div>
    </div>
  )
}

/** The desk's name, what it is for, how much waits, and the three ways in. */
function DeskHeader({ items }) {
  const oldest = items?.[0]

  return (
    <header className="relative isolate flex flex-col gap-5">
      <svg aria-hidden="true" viewBox="0 0 700 200" preserveAspectRatio="none" className="pointer-events-none absolute -top-16 right-0 -z-10 hidden h-48 w-[58%] md:block">
        <path d="M60 200C170 120 260 110 360 140S560 90 700 60V200Z" className="fill-seafoam/80" />
        <path d="M260 200C360 150 450 150 540 165S650 140 700 130V200Z" className="fill-seafoam-strong/70" />
      </svg>

      <div className="flex flex-col gap-2">
        <p className="flex items-center gap-3 font-bold text-brand-hover">
          {t('staff.desk.brand')}
          <span aria-hidden="true" className="h-0.5 w-16 rounded-full bg-brand-deep/60" />
        </p>
        <h1 className="text-[2.5rem] leading-[1.05] font-extrabold tracking-[-0.03em] text-brand-deep sm:text-[3.25rem]">
          {t('staff.desk.title')}
        </h1>
        <p className="max-w-2xl text-lg text-fg">{t('staff.desk.lead')}</p>
        {items && (
          <p className="text-fg-muted" aria-live="polite">
            {items.length === 0
              ? t('staff.desk.nothingWaiting')
              : `${t('staff.desk.waiting', { count: items.length })} · ${t('staff.desk.oldest', { time: formatRelativeTime(oldest.since) })}`}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2.5">
        <Button as={Link} to="/staff/review" className="rounded-pill bg-brand-deep hover:bg-brand-hover">
          <ClipboardCheck size={17} aria-hidden="true" />
          {t('staff.desk.actions.reviewReports')}
        </Button>
        <Button as={Link} to="/staff/matches" variant="secondary" className="rounded-pill">
          <Link2 size={17} aria-hidden="true" />
          {t('staff.desk.actions.reviewMatches')}
        </Button>
        <Button as={Link} to="/staff/verification" variant="secondary" className="rounded-pill">
          <ShieldCheck size={17} aria-hidden="true" />
          {t('staff.desk.actions.verify')}
        </Button>
      </div>
    </header>
  )
}

const KIND_PILLS = {
  publication: 'bg-brand-soft text-brand-hover',
  revision: 'bg-seafoam-strong text-brand-deep',
  verification: 'bg-accent-soft text-lost',
  answer: 'bg-accent-soft text-lost',
}

/** The warm band: everything waiting on a coordinator, oldest first. */
function WorkWaiting({ items }) {
  const calm = items.length === 0

  return (
    <section
      aria-labelledby="work-heading"
      className={cn(
        'relative isolate overflow-hidden rounded-[2rem] p-5 shadow-card sm:p-7',
        calm
          ? 'bg-linear-140 from-seafoam-strong to-seafoam'
          : 'bg-linear-140 from-accent/30 via-accent-soft to-warm-band',
      )}
    >
      <div className="flex items-start gap-4">
        <span aria-hidden="true" className={cn('hidden size-14 shrink-0 items-center justify-center rounded-full sm:flex', calm ? 'bg-panel text-brand' : 'bg-accent text-fg')}>
          <ClipboardCheck size={26} />
        </span>
        <div>
          <h2 id="work-heading" className="text-[1.6rem] leading-tight font-bold tracking-tight text-brand-deep sm:text-[2rem]">
            {t('staff.desk.workTitle')}
            {!calm && (
              <span className="ml-2 align-middle text-base font-bold text-lost tabular-nums">
                {items.length}
                <span className="sr-only"> {t('shell.workspace.item', { count: items.length })}</span>
              </span>
            )}
          </h2>
          <p className="mt-1 text-fg">{calm ? t('staff.desk.calmBody') : t('staff.desk.workLead')}</p>
        </div>
      </div>

      {!calm && (
        <ul className="mt-6 flex flex-col divide-y divide-accent/25 rounded-[1.5rem] bg-panel/60 px-1 sm:px-2">
          {items.map((item, index) => (
            <WorkRow key={item.key} item={item} first={index === 0} />
          ))}
        </ul>
      )}
    </section>
  )
}

function WorkRow({ item, first }) {
  const title = item.pair ? <PairingName lost={item.pair.lost} found={item.pair.found} /> : item.name

  return (
    <li className="flex items-start gap-4 p-3 sm:p-4">
      <WorkPhoto photos={item.photos} />

      <div className="flex min-w-0 flex-1 flex-wrap items-end justify-between gap-x-4 gap-y-3 md:flex-nowrap md:items-center">
        <div className="w-full min-w-0 md:w-auto md:flex-1">
          <span className={cn('inline-block rounded-pill px-2.5 py-0.5 text-xs font-bold', KIND_PILLS[item.kind])}>
            {t(`staff.desk.kind.${item.kind}`)}
          </span>
          <h3 className="mt-1.5 text-lg leading-snug font-extrabold tracking-tight text-fg">
            {title}
            <span className="block text-sm font-semibold text-fg-muted sm:inline sm:text-base">
              <span className="hidden sm:inline"> · </span>
              {t(`staff.desk.headline.${item.kind}`)}
            </span>
          </h3>
          <p className="text-sm text-fg" lang={item.bodyLang}>{item.body}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-sm text-fg-muted">
            {item.city && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={14} className="shrink-0" aria-hidden="true" />
                {item.city}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <CalendarDays size={14} className="shrink-0" aria-hidden="true" />
              {t('staff.review.since', { time: formatRelativeTime(item.since) })}
            </span>
          </p>
        </div>

        <Button
          as={Link}
          to={item.to}
          size="sm"
          variant={first ? 'accent' : 'secondary'}
          className="shrink-0 rounded-pill"
        >
          {t(`staff.desk.action.${item.kind}`)}
          <ArrowRight size={14} aria-hidden="true" />
          <span className="sr-only">: {title}</span>
        </Button>
      </div>
    </li>
  )
}

/** One photograph, or the two of a pairing side by side in the same frame. */
function WorkPhoto({ photos }) {
  const frame = 'size-20 shrink-0 overflow-hidden rounded-[1.1rem] bg-surface-muted shadow-card sm:h-24 sm:w-36'

  if (photos.length === 2) {
    return (
      <span aria-hidden="true" className={cn(frame, 'grid grid-cols-2 gap-0.5')}>
        {photos.map((url, index) => (
          <img key={index} src={url ?? photoPlaceholder} alt="" loading="lazy" className="size-full object-cover object-[50%_35%]" />
        ))}
      </span>
    )
  }

  return <img src={photos[0] ?? photoPlaceholder} alt="" loading="lazy" className={cn(frame, 'object-cover object-[50%_35%]')} />
}

/** Open cases, the ones in a pairing first: what is already being handled. */
function ActiveCases({ reports, pairs }) {
  const openPair = (report) =>
    pairs.find(
      ({ match }) =>
        [MATCH_STATUSES.VERIFICATION_REQUESTED, MATCH_STATUSES.UNDER_REVIEW, MATCH_STATUSES.SUGGESTED].includes(match.status) &&
        (match.lostReportId === report.id || match.foundReportId === report.id),
    )
  const rank = (report) => {
    const pair = openPair(report)
    if (!pair) return 2
    return MATCH_STATUSES_AWAITING_STAFF.includes(pair.match.status) ? 0 : 1
  }
  const shown = [...reports]
    .sort((a, b) => rank(a) - rank(b) || time(b.updatedAt) - time(a.updatedAt))
    .slice(0, 3)

  return (
    <section aria-labelledby="cases-heading" className="relative isolate">
      <svg aria-hidden="true" viewBox="0 0 1200 300" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-20 -z-10 h-[calc(100%-4rem)] w-full">
        <path d="M0 90C220 30 420 130 640 80S1000 20 1200 70V300H0Z" className="fill-seafoam/70" />
      </svg>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="cases-heading" className="text-[1.6rem] font-bold tracking-tight text-brand-deep">{t('staff.desk.casesTitle')}</h2>
          <p className="text-fg-muted">{t('staff.desk.casesLead')}</p>
        </div>
        <Link to="/staff/reports" className="inline-flex items-center gap-1.5 font-semibold text-brand-hover hover:underline">
          {t('staff.desk.viewAll')}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      {shown.length === 0 ? (
        <p className="mt-4 text-fg-muted">{t('staff.desk.noCases')}</p>
      ) : (
        <ul className="mt-5 grid gap-4 sm:grid-cols-3">
          {shown.map((report) => (
            <CaseCard key={report.id} report={report} pair={openPair(report)} />
          ))}
        </ul>
      )}
    </section>
  )
}

function CaseCard({ report, pair }) {
  const photo = photoOf(report)

  return (
    <li className="group relative flex overflow-hidden rounded-[1.25rem] bg-panel shadow-card ring-1 ring-black/5 transition-shadow hover:shadow-raised has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-brand sm:flex-col">
      <div className="relative w-28 shrink-0 bg-surface-muted sm:aspect-[16/10] sm:w-auto">
        <img src={photo ?? photoPlaceholder} alt="" loading="lazy" className="size-full object-cover object-[50%_35%]" />
        <ReportTypeBadge reportType={report.reportType} size="sm" className="absolute top-2.5 left-2.5 shadow-card" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-3.5">
        <h3 className="text-base font-extrabold tracking-tight text-fg sm:text-lg">
          <Link to={`/pet/${report.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {reportName(report)}
          </Link>
        </h3>
        <span className="self-start">
          {pair ? (
            <MatchStatusBadge status={pair.match.status} className="px-2.5 py-0.5 text-xs" />
          ) : (
            <StatusBadge status={report.status} variant="pill" />
          )}
        </span>
        <p className="flex items-center gap-1.5 text-sm text-fg-muted">
          <MapPin size={14} className="shrink-0" aria-hidden="true" />
          {report.location.city}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-fg-muted">
          <CalendarDays size={14} className="shrink-0" aria-hidden="true" />
          {formatDate(report.incidentDate)}
        </p>
      </div>
    </li>
  )
}

const STAGE_WORDS = () => ({
  [MATCH_STATUSES.SUGGESTED]: MATCH_STATUS_LABELS[MATCH_STATUSES.SUGGESTED],
  [MATCH_STATUSES.VERIFICATION_REQUESTED]: MATCH_STATUS_LABELS[MATCH_STATUSES.VERIFICATION_REQUESTED],
  [MATCH_STATUSES.UNDER_REVIEW]: t('matching.moreInfoRequested'),
  [MATCH_STATUSES.CONFIRMED]: MATCH_STATUS_LABELS[MATCH_STATUSES.CONFIRMED],
  [MATCH_STATUSES.REJECTED]: t('matching.ruledOutCoordinator'),
  [MATCH_STATUSES.DISMISSED]: t('matching.ruledOutReporter'),
})

const DOTS = {
  submitted: 'bg-accent',
  changes: 'bg-brand',
  answer: 'bg-accent',
  [MATCH_STATUSES.SUGGESTED]: 'bg-accent',
  [MATCH_STATUSES.VERIFICATION_REQUESTED]: 'bg-brand',
  [MATCH_STATUSES.UNDER_REVIEW]: 'bg-brand',
  [MATCH_STATUSES.CONFIRMED]: 'bg-success',
  [MATCH_STATUSES.REJECTED]: 'bg-border-strong',
  [MATCH_STATUSES.DISMISSED]: 'bg-border-strong',
}

/**
 * What changed lately, from the records themselves: reports submitted, changes
 * submitted, pairings moving stage, answers received. A coordinator cannot
 * read the activity logs, and does not need to: these are the case events.
 */
function Activity({ data }) {
  const words = STAGE_WORDS()
  const entries = [
    ...data.review.map((report) => ({
      key: `s${report.id}`,
      dot: 'submitted',
      title: t('staff.desk.activity.submitted', { name: reportName(report) }),
      detail: t('staff.desk.activity.submittedBody'),
      when: report.updatedAt,
      to: `/pet/${report.id}`,
    })),
    ...data.revisions.map((revision) => ({
      key: `r${revision.revisionId}`,
      dot: 'changes',
      title: t('staff.desk.activity.changes', {
        name: revision.petName ?? t('common.nameUnknown', { species: speciesLabel(revision.species) }),
      }),
      when: revision.updatedAt,
      to: `/pet/${revision.reportId}`,
    })),
    ...data.pairs.map(({ match, lostReport, foundReport }) => ({
      key: `m${match.id}`,
      dot: match.status,
      title: (
        <>
          {words[match.status] ?? match.status}: <PairingName lost={lostReport} found={foundReport} />
        </>
      ),
      when: match.updatedAt,
      to: MATCH_STATUSES_AWAITING_STAFF.includes(match.status) ? `/staff/verification#match-${match.id}` : `/staff/matches#match-${match.id}`,
    })),
    ...Object.values(data.replies).flat().map((reply) => ({
      key: `a${reply.id}`,
      dot: 'answer',
      title: reply.title,
      titleLang: 'en',
      when: reply.createdAt,
      to: `/staff/verification#match-${reply.matchId}`,
    })),
  ]
    .sort((a, b) => time(b.when) - time(a.when))
    .slice(0, 6)

  return (
    <section aria-labelledby="activity-heading" className="overflow-hidden rounded-[2rem] bg-panel shadow-card ring-1 ring-black/5">
      <h2 id="activity-heading" className="relative isolate overflow-hidden bg-brand-deep px-6 py-4 text-xl font-bold text-fg-inverted">
        <svg aria-hidden="true" viewBox="0 0 300 60" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 size-full">
          <path d="M0 40C60 20 120 50 190 34S270 20 300 28" fill="none" className="stroke-seafoam/15" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
        {t('staff.desk.activityTitle')}
      </h2>

      {entries.length === 0 ? (
        <p className="px-6 py-5 text-fg-muted">{t('staff.desk.noActivity')}</p>
      ) : (
        <ol className="flex flex-col px-6 py-4">
          {entries.map((entry, index) => (
            <li key={entry.key} className="relative flex gap-3 pb-4 last:pb-0">
              {index < entries.length - 1 && (
                <span aria-hidden="true" className="absolute top-4 bottom-0 left-[5px] w-px bg-border" />
              )}
              <span aria-hidden="true" className={cn('relative mt-1.5 size-[11px] shrink-0 rounded-full ring-4 ring-panel', DOTS[entry.dot] ?? 'bg-brand')} />
              <div className="min-w-0">
                <Link to={entry.to} className="font-semibold text-fg hover:underline" lang={entry.titleLang}>
                  {entry.title}
                </Link>
                {entry.detail && <p className="text-sm text-fg-muted">{entry.detail}</p>}
                <p className="text-sm text-fg-muted">{formatRelativeTime(entry.when)}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/**
 * Real counts, split by whose move it is: the coordinator's queues first
 * (amber when something waits), then what waits on reporters, then the size
 * of the open caseload.
 */
function QueueSummary({ rows }) {
  return (
    <section aria-labelledby="summary-heading" className="rounded-[2rem] bg-seafoam p-5 shadow-card sm:p-6">
      <h2 id="summary-heading" className="flex items-center gap-2 text-xl font-bold text-brand-deep">
        <Layers size={20} aria-hidden="true" />
        {t('staff.desk.summaryTitle')}
      </h2>
      <ul className="mt-4 flex flex-col divide-y divide-brand/10 rounded-[1.25rem] bg-panel px-2">
        {rows.map((row) => {
          const Icon = row.icon
          return (
            <li key={row.key}>
              <Link to={row.to} className="flex min-h-12 items-center gap-3 rounded-control px-2 py-2.5 text-sm text-fg hover:bg-surface">
                <Icon size={17} className="shrink-0 text-brand" aria-hidden="true" />
                <span className="min-w-0 flex-1">{t(`staff.desk.summary.${row.key}`)}</span>
                <span
                  className={cn(
                    'min-w-8 rounded-pill px-2 py-0.5 text-center font-bold tabular-nums',
                    row.yours && row.count > 0 ? 'bg-accent text-fg' : 'bg-surface-muted text-fg',
                  )}
                >
                  {row.count}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
