import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, HandHeart, MapPin, PawPrint, Plus, TriangleAlert } from 'lucide-react'
import { Button, LoadingSkeleton } from '@/components/ui'
import { PageHeader } from '@/components/PageHeader'
import { caseState, lastRevisionNotApproved, primaryPhoto, publicationNote } from '@/components/customer/caseState'
import {
  MATCH_STATUSES,
  NOTIFICATION_TYPES,
  PUBLICATION_STATUSES,
  REPORT_STATUSES,
  REPORT_TYPES,
  speciesLabel,
} from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { notificationService, petService } from '@/services'
import { cn } from '@/utils/cn'
import { formatDate, formatShortDate } from '@/utils/date'
import { loadDashboardSummary } from './dashboardSummary'
import { t, tList } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'
import greetPhoto from '@/assets/img-036-about-hero-sm.webp'

/** How many timeline entries the Overview shows. It summarises; it is not the log. */
const TIMELINE_LIMIT = 5

async function loadOverview() {
  const summary = await loadDashboardSummary()
  const { reports, openMatches, returnedReports } = summary
  const ownIds = new Set(reports.map((report) => report.id))

  // Reports whose detail carries something the list does not: a revision
  // (waiting, or not approved with its note) on a published open report, or
  // the coordinator's note on one that was not approved or was removed.
  const needDetail = reports.filter(
    (report) =>
      (report.publicationStatus === PUBLICATION_STATUSES.PUBLISHED &&
        [REPORT_STATUSES.ACTIVE, REPORT_STATUSES.POSSIBLE_MATCH].includes(report.status)) ||
      [PUBLICATION_STATUSES.REJECTED, PUBLICATION_STATUSES.REMOVED].includes(report.publicationStatus),
  )
  const otherIds = [
    ...new Set(openMatches.flatMap((match) => [match.lostReportId, match.foundReportId]).filter((id) => !ownIds.has(id))),
  ]

  const [activity, drafts, notifications, details, others, returnedDetails] = await Promise.all([
    petService.getRecentActivity(TIMELINE_LIMIT),
    petService.getDrafts(),
    notificationService.getNotifications(summary.user.id),
    // A handful per account: the reports one person has open. Each is one
    // request; fine at this scale (noted in docs/ui-inventory.md).
    Promise.all(needDetail.map((report) => petService.getReportById(report.id))),
    Promise.all(otherIds.map((id) => petService.getReportById(id))),
    Promise.all(returnedReports.map((report) => petService.getReportById(report.id))),
  ])

  // The coordinator's latest question per pairing: `staff_reviewed` is only
  // raised by "request more information" (as on Possible Matches).
  const questions = {}
  for (const notification of notifications) {
    if (notification.type === NOTIFICATION_TYPES.STAFF_REVIEWED && notification.matchId) {
      questions[notification.matchId] ??= notification.body
    }
  }

  return {
    ...summary,
    activity,
    drafts,
    questions,
    detailById: Object.fromEntries(details.map((report) => [report.id, report])),
    otherById: Object.fromEntries(others.map((report) => [report.id, report])),
    returnedDetails,
  }
}

/**
 * My Paws&Found — the customer's personal case desk (2026-11-16, Kyle and
 * Elara's mockup).
 *
 * It answers "what needs my attention right now?" before anything else. Not
 * statistics: the counts live in the navigation. In order:
 *
 *   Needs your attention  only real states — a possible match waiting on the
 *                         reporter, a coordinator's question, a report or
 *                         changes not approved, a draft (all asking something
 *                         of them); then verification in progress, changes
 *                         waiting for review, a report in review (in progress)
 *   Your cases            the reporter's own open reports, photo first, each
 *                         with one plain-language state
 *   Recent activity       a quiet timeline beside them
 *   Returned home         resolved cases, smaller and warm
 *
 * A brand-new account gets a welcome with the two ways to start instead.
 */
/** Morning, afternoon or evening in Manila, whatever the device's clock zone. */
function partOfDay() {
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Manila' }).format(new Date()))
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
}

export function DashboardOverviewPage() {
  const { data, error, isLoading } = useAsync(loadOverview)

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t('dashboard.title')} compact />
        <LoadingSkeleton lines={6} />
      </div>
    )
  }
  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t('dashboard.title')} compact />
        <p role="alert" className="text-sm text-danger">
          {t('dashboard.failed', { message: errorText(error) })}
        </p>
      </div>
    )
  }

  const { user, reports, openMatches, drafts, activity, returnedDetails, detailById, otherById, questions } = data
  const firstName = user.fullName.split(' ')[0]
  const isNew = reports.length === 0 && drafts.length === 0
  const reportById = Object.fromEntries(reports.map((report) => [report.id, report]))
  const matchesOf = (report) => openMatches.filter((match) => match.lostReportId === report.id || match.foundReportId === report.id)
  const items = attentionItems({ reports, drafts, openMatches, detailById, otherById, reportById, questions })
  const needsAction = items.some((item) => item.tone === 'action')
  const cases = reports.filter(
    (report) =>
      report.publicationStatus === PUBLICATION_STATUSES.PUBLISHED &&
      [REPORT_STATUSES.ACTIVE, REPORT_STATUSES.POSSIBLE_MATCH].includes(report.status),
  )

  return (
    <div className="settle-stagger flex flex-col gap-8">
      <title>{`${t('dashboard.title')} · Paws&Found`}</title>

      {/* Bold pass: a greeting band, by the time of day in the Philippines,
          with the doorway photograph and a route arriving home. */}
      <header className="relative isolate flex flex-wrap items-end justify-between gap-x-6 gap-y-4 overflow-hidden rounded-environment bg-brand-deep p-6 text-fg-inverted shadow-raised sm:p-8">
        <img src={greetPhoto} alt="" aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 hidden h-full w-[42%] object-cover object-[60%_50%] opacity-90 md:block" />
        <span aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 hidden w-[42%] bg-gradient-to-r from-brand-deep via-brand-deep/40 to-transparent md:block" />
        <div className="max-w-xl">
          <h1 className="text-[2.3rem] leading-[1.05] font-extrabold tracking-[-0.03em] sm:text-[3.2rem]">
            {isNew ? t('desk.welcome', { name: firstName }) : t(`desk.${partOfDay()}`, { name: firstName })}
          </h1>
          {!isNew && <p className="mt-1 text-lg text-seafoam">{t('desk.lead')}</p>}
        </div>
        {!isNew && <ReportActions />}
      </header>

      {isNew ? (
        <NewAccount />
      ) : (
        <div className="settle-stagger grid items-start gap-8 xl:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
          <AttentionBand items={items} needsAction={needsAction} />
          {/* Beside the attention band on a laptop; after the cases below it. */}
          <div className="order-3 flex min-w-0 flex-col overflow-hidden rounded-[2rem] shadow-raised xl:order-none">
            <section aria-labelledby="activity-heading" className="relative isolate overflow-hidden bg-brand-deep p-6 text-fg-inverted sm:p-7">
              <svg aria-hidden="true" viewBox="0 0 300 300" fill="none" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 size-full">
                {['M0 60C80 40 140 90 220 70S290 40 300 50', 'M0 160C90 140 150 190 230 170S290 140 300 150', 'M0 260C70 240 160 280 240 262S290 240 300 250'].map((d) => (
                  <path key={d} d={d} className="stroke-seafoam/10" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                ))}
              </svg>
              <h2 id="activity-heading" className="text-2xl font-bold tracking-tight text-fg-inverted">{t('desk.activityTitle')}</h2>
              {activity.length === 0 ? (
                <p className="mt-3 text-seafoam">{t('desk.noActivity')}</p>
              ) : (
                <ol className="mt-5">
                  {activity.map((entry, index) => (
                    <TimelineEntry key={entry.id} entry={entry} userName={user.fullName} isLast={index === activity.length - 1} />
                  ))}
                </ol>
              )}
            </section>

            {returnedDetails.length > 0 && (
              <section aria-labelledby="returned-heading" className="relative isolate overflow-hidden bg-[linear-gradient(180deg,var(--color-accent-soft),var(--color-warm-band))] p-6 sm:p-7">
                <h2 id="returned-heading" className="flex items-center gap-2 text-2xl font-bold tracking-tight text-fg">
                  <HandHeart size={22} className="shrink-0 text-accent-hover" aria-hidden="true" />
                  {t('desk.returnedTitle')}
                </h2>
                <ul className="mt-4 flex flex-col gap-3">
                  {returnedDetails.map((report) => (
                    <ReturnedRow key={report.id} report={report} />
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Your cases: the full width, so the photographs have room. */}
          <div className="relative isolate order-2 xl:order-none xl:col-span-2">
            <svg aria-hidden="true" viewBox="0 0 1200 300" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-16 -z-10 h-[calc(100%-2rem)] w-full lg:-inset-x-6 lg:w-[calc(100%+3rem)]">
              <path d="M0 80C220 20 420 120 640 70S1000 10 1200 60V300H0Z" className="fill-seafoam/70" />
              <path d="M0 150C260 110 520 190 780 140S1080 100 1200 130" fill="none" className="stroke-accent/45" strokeWidth="2" strokeDasharray="4 9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {/* Leaves at the desk's lower corner, as in the mockup. */}
            <svg aria-hidden="true" viewBox="0 0 220 200" className="pointer-events-none absolute -right-8 -bottom-6 -z-10 hidden w-44 -scale-x-100 xl:block">
              <g className="fill-brand-hover">
                <path d="M0 0C18-26 58-30 86-6C58 22 18 22 0 0Z" transform="translate(20 190) rotate(-70) scale(1.3)" opacity="0.7" />
                <path d="M0 0C18-26 58-30 86-6C58 22 18 22 0 0Z" transform="translate(40 195) rotate(-40) scale(1.5)" opacity="0.6" />
              </g>
              <g className="fill-brand">
                <path d="M0 0C18-26 58-30 86-6C58 22 18 22 0 0Z" transform="translate(70 200) rotate(-55) scale(1.1)" opacity="0.5" />
              </g>
            </svg>
              <section aria-labelledby="cases-heading">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="border-l-4 border-brand pl-3">
                    <h2 id="cases-heading" className="text-[1.75rem] font-bold tracking-tight text-brand-deep sm:text-[2rem]">{t('desk.casesTitle')}</h2>
                    <p className="text-fg-muted">{t('desk.casesLead')}</p>
                  </div>
                  <Link to="/dashboard/reports" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand-hover hover:underline">
                    {t('desk.viewAllReports')}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
                {cases.length === 0 ? (
                  <p className="mt-4 text-fg-muted">{t('desk.noCases')}</p>
                ) : (
                  <ul className="mt-6 grid grid-cols-1 gap-3 px-0 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 2xl:grid-cols-4">
                    {cases.map((report) => (
                      <li key={report.id} className="flex">
                        <CaseCard report={report} state={caseState(report, { detail: detailById[report.id], matches: matchesOf(report) })} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
          </div>
        </div>
      )}
    </div>
  )
}

/** The two ways to start a report, compact: the cases are the page's subject. */
function ReportActions() {
  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
      <Button as={Link} to="/report/lost" variant="accent" className="px-3 text-sm whitespace-nowrap sm:px-5 sm:text-base">
        <Plus size={17} className="shrink-0" aria-hidden="true" />
        {t('nav.reportLost')}
      </Button>
      <Button as={Link} to="/report/found" variant="secondary" className="px-3 text-sm whitespace-nowrap sm:px-5 sm:text-base">
        <Plus size={17} className="shrink-0" aria-hidden="true" />
        {t('nav.reportFound')}
      </Button>
    </div>
  )
}

/**
 * Everything that is waiting on the reporter, or in progress for them, from
 * the states the system really has. Asking something of them first.
 */
function attentionItems({ reports, drafts, openMatches, detailById, otherById, reportById, questions }) {
  const action = []
  const info = []
  const nameOf = (report) => report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })

  for (const match of openMatches) {
    if (match.status === MATCH_STATUSES.CONFIRMED) continue
    const mine = reportById[match.lostReportId] ?? reportById[match.foundReportId]
    if (!mine) continue
    const otherId = mine.id === match.lostReportId ? match.foundReportId : match.lostReportId
    const other = otherById[otherId]
    const to = `/dashboard/matches#match-${match.id}`
    if (match.status === MATCH_STATUSES.SUGGESTED) {
      action.push({
        key: `m${match.id}`, report: mine, tag: 'match', tone: 'action', state: t('desk.item.matchState'),
        body: t('desk.item.matchBody', { kind: t(`labels.reportType.${other?.reportType ?? 'found'}`).toLowerCase(), name: nameOf(mine) }),
        to, label: t('desk.action.reviewMatch'),
      })
    } else if (match.status === MATCH_STATUSES.UNDER_REVIEW && questions[match.id]) {
      action.push({
        key: `q${match.id}`, report: mine, tag: 'question', tone: 'action', state: t('desk.item.questionState'),
        body: questions[match.id], bodyLang: 'en', to, label: t('desk.action.answer'),
      })
    } else {
      info.push({
        key: `v${match.id}`, report: mine, tag: 'verification', tone: 'info', state: t('desk.item.verificationState'),
        body: t('desk.item.verificationBody'), to, label: t('desk.action.openMatch'),
      })
    }
  }

  for (const report of reports) {
    const detail = detailById[report.id]
    const view = `/pet/${report.id}`
    const edit = `/dashboard/reports/${report.id}/edit`
    if (report.publicationStatus === PUBLICATION_STATUSES.REJECTED) {
      action.push({ key: `p${report.id}`, report, tag: 'report', tone: 'action', state: t('desk.item.notApprovedState'),
        body: t('desk.item.notApprovedBody'), note: publicationNote(detail), to: edit, label: t('desk.action.editResubmit') })
    } else if (report.publicationStatus === PUBLICATION_STATUSES.PENDING_REVIEW) {
      info.push({ key: `r${report.id}`, report, tag: 'report', tone: 'info', state: t('desk.item.inReviewState'),
        body: t('desk.item.inReviewBody'), to: view, label: t('desk.action.viewReport') })
    } else if (report.publicationStatus === PUBLICATION_STATUSES.REMOVED) {
      info.push({ key: `x${report.id}`, report, tag: 'report', tone: 'info', state: t('desk.item.removedState'),
        body: t('desk.item.removedBody'), note: publicationNote(detail), to: view, label: t('desk.action.viewReport') })
    } else if (detail?.pendingRevision) {
      info.push({ key: `c${report.id}`, report, tag: 'report', tone: 'info', state: t('desk.item.changesWaitingState'),
        body: t('desk.item.changesWaitingBody'), to: view, label: t('desk.action.viewReport') })
    } else {
      const refused = lastRevisionNotApproved(detail)
      if (refused) {
        action.push({ key: `n${report.id}`, report, tag: 'report', tone: 'action', state: t('desk.item.changesNotApprovedState'),
          body: t('desk.item.changesNotApprovedBody'), note: refused.note, to: edit, label: t('desk.action.editAgain') })
      }
    }
  }

  for (const draft of drafts) {
    const isFound = draft.reportType === REPORT_TYPES.FOUND
    action.push({
      key: `d${draft.id}`, report: null, tag: 'draft', tone: 'action',
      title: draft.petName || (isFound ? t('desk.item.draftFound') : t('desk.item.draftLost')),
      state: t('desk.item.draftBody'),
      body: draft.updatedAt ? t('desk.item.draftEdited', { date: formatShortDate(draft.updatedAt) }) : '',
      to: `/report/${draft.reportType}?draft=${draft.id}`, label: t('desk.action.continueDraft'),
    })
  }

  return [...action, ...info]
}

/**
 * The hero of the page. Warm when something asks for the reporter, calm
 * seafoam when everything listed is simply in progress, and a quiet line when
 * there is nothing at all, so Your cases leads instead.
 */
function AttentionBand({ items, needsAction }) {
  if (items.length === 0) {
    return (
      <p className="flex items-center gap-2.5 rounded-[1.75rem] bg-seafoam px-6 py-5 text-lg font-semibold text-fg">
        <PawPrint size={20} className="shrink-0 text-brand" aria-hidden="true" />
        {t('desk.nothingNeeded')}
      </p>
    )
  }

  return (
    <section
      aria-labelledby="attention-heading"
      className={cn(
        'relative isolate overflow-hidden rounded-[2rem] p-5 shadow-card sm:p-8',
        needsAction
          ? 'bg-linear-140 from-accent/30 via-accent-soft to-warm-band'
          : 'bg-linear-140 from-seafoam-strong to-seafoam',
      )}
    >
      <PawPrint aria-hidden="true" size={150} className={cn('pointer-events-none absolute -top-6 right-6 -z-10 rotate-12', needsAction ? 'text-accent/20' : 'text-brand/10')} />
      <div className={cn('border-l-4 pl-3', needsAction ? 'border-accent' : 'border-brand')}>
        <h2 id="attention-heading" className="text-[1.75rem] leading-tight font-bold tracking-tight text-brand-deep sm:text-[2.25rem]">
          {needsAction ? t('desk.attentionTitle') : t('desk.updatesTitle')}
        </h2>
        <p className="text-fg-muted">{needsAction ? t('desk.attentionLead') : t('desk.updatesLead')}</p>
      </div>
      <ul className="mt-6 flex flex-col divide-y divide-accent/25 rounded-[1.5rem] bg-panel/55 px-1 sm:px-2">
        {items.map((item) => (
          <AttentionRow key={item.key} item={item} />
        ))}
      </ul>
    </section>
  )
}

function AttentionRow({ item }) {
  const photo = primaryPhoto(item.report)
  const title = item.title ?? (item.report.petName ?? t('common.nameUnknown', { species: speciesLabel(item.report.species) }))
  const isAction = item.tone === 'action'

  return (
    <li className="flex items-start gap-4 p-3 sm:p-4">
      {photo?.url ? (
        <img src={photo.url} alt="" loading="lazy" className="size-20 shrink-0 rounded-[1.1rem] bg-surface-muted object-cover object-[50%_35%] shadow-card sm:h-28 sm:w-36" />
      ) : (
        <span aria-hidden="true" className="flex size-20 shrink-0 items-center justify-center rounded-[1.1rem] bg-warm-band text-accent-hover/60 ring-1 ring-accent/20 sm:h-28 sm:w-36">
          <PawPrint size={26} />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-wrap items-end justify-between gap-x-4 gap-y-3 md:flex-nowrap md:items-center">
        <div className="w-full min-w-0 md:w-auto md:flex-1">
          <span
            className={cn(
              'inline-block rounded-pill px-2.5 py-0.5 text-xs font-bold',
              item.tag === 'draft' ? 'bg-surface-muted text-fg-muted' : isAction ? 'bg-accent-soft text-lost' : 'bg-brand-soft text-brand-hover',
            )}
          >
            {t(`desk.tag.${item.tag}`)}
          </span>
          <h3 className="mt-1.5 text-xl leading-snug font-extrabold tracking-tight text-fg">{title}</h3>
          <p className="font-semibold text-fg">{item.state}</p>
          {item.body && (
            <p className="text-sm text-fg-muted" lang={item.bodyLang}>
              {item.body}
            </p>
          )}
          {item.note && <p className="mt-1 text-sm text-fg">{t('desk.item.note', { note: item.note })}</p>}
        </div>
        <Button as={Link} to={item.to} variant={isAction ? 'accent' : 'secondary'} size="sm" className="shrink-0">
          {item.label}
          <span className="sr-only">: {title}</span>
          <ArrowRight size={15} aria-hidden="true" />
        </Button>
      </div>
    </li>
  )
}

/** One open case, photo first, one plain-language state; the whole card opens it. */
function CaseCard({ report, state }) {
  const photo = primaryPhoto(report)
  const isFound = report.reportType === REPORT_TYPES.FOUND
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })
  const stateTone = {
    action: 'bg-accent-soft text-lost',
    info: 'bg-brand-soft text-brand-hover',
    calm: 'bg-surface-muted text-fg',
    resolved: 'bg-success-soft text-success-ink',
    muted: 'bg-surface-muted text-fg-muted',
  }[state.tone]

  return (
    <article className="group relative flex w-full flex-row overflow-hidden rounded-[1.25rem] bg-panel shadow-card sm:flex-col sm:rounded-[1.5rem] ring-1 ring-black/5 transition-shadow hover:shadow-raised has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-brand">
      <div className="relative w-28 shrink-0 overflow-hidden bg-surface-muted sm:aspect-[5/4] sm:w-auto">
        {photo?.url && <img src={photo.url} alt="" loading="lazy" className="size-full object-cover object-[50%_35%] motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.03]" />}
        <span
          className={cn(
            'absolute top-2 left-2 rounded-pill px-2 py-0.5 text-xs font-bold uppercase shadow-card sm:top-3 sm:left-3 sm:px-2.5 sm:py-1',
            isFound ? 'bg-brand text-fg-inverted' : 'bg-accent text-fg',
          )}
        >
          {isFound ? t('labels.reportType.found') : t('labels.reportType.lost')}
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-3 sm:gap-2 sm:p-4">
        <h3 className="text-lg font-extrabold tracking-tight text-fg sm:text-2xl">
          <Link to={`/pet/${report.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {name}
          </Link>
        </h3>
        <p className={cn('w-fit rounded-pill px-2.5 py-0.5 text-sm font-semibold', stateTone)}>{t(`cases.state.${state.key}`)}</p>
        <p className="mt-auto flex items-center gap-1.5 pt-1 text-sm text-fg-muted">
          <MapPin size={15} className="shrink-0" aria-hidden="true" />
          {report.location.city}
        </p>
        <p className="flex items-center justify-between gap-2 text-sm text-fg-muted">
          <span className="flex items-center gap-1.5">
            <CalendarDays size={15} className="shrink-0" aria-hidden="true" />
            {formatDate(report.incidentDate)}
          </span>
          <ArrowRight size={18} className="shrink-0 text-fg-subtle transition-transform group-hover:text-brand-hover motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
        </p>
      </div>
    </article>
  )
}

/** Status → marker colour on the timeline. Decorative; the sentence carries it. */
const TIMELINE_DOTS = {
  [REPORT_STATUSES.ACTIVE]: 'bg-seafoam-strong',
  [REPORT_STATUSES.POSSIBLE_MATCH]: 'bg-accent',
  [REPORT_STATUSES.RETURNED]: 'bg-success',
  [REPORT_STATUSES.CLOSED]: 'bg-seafoam/60',
}

function TimelineEntry({ entry, userName, isLast }) {
  const { title, detail } = describeActivity(entry)
  const byOther = entry.actorName && entry.actorName !== userName

  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!isLast && <span className="absolute top-4 bottom-0 left-[5px] w-px bg-seafoam/30" aria-hidden="true" />}
      <span className={cn('relative mt-1.5 size-[11px] shrink-0 rounded-full ring-4 ring-brand-deep', TIMELINE_DOTS[entry.status] ?? 'bg-seafoam')} aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link to={`/pet/${entry.reportId}`} className="font-semibold text-fg-inverted hover:underline">
          {title}
        </Link>
        {detail && <p className="text-sm text-seafoam">{detail}</p>}
        <p className="text-sm text-seafoam/70">
          {formatShortDate(entry.createdAt)}
          {byOther && ` · ${t('dashboard.by', { name: entry.actorName })}`}
        </p>
      </div>
    </li>
  )
}

/** A status change, as a sentence. Presentation only. */
function describeActivity(entry) {
  const named = entry.reportType !== REPORT_TYPES.FOUND
  const name = entry.reportLabel
  const note = entry.note?.trim()
  const detail = note && note !== 'Report created.' ? note : ''

  switch (entry.status) {
    case REPORT_STATUSES.POSSIBLE_MATCH:
      return { title: named ? t('dashboard.activity.matchNamed', { name }) : t('dashboard.activity.match'), detail }
    case REPORT_STATUSES.RETURNED:
      return { title: named ? t('dashboard.activity.returnedNamed', { name }) : t('dashboard.activity.returned'), detail }
    case REPORT_STATUSES.CLOSED:
      return { title: named ? t('dashboard.activity.closedNamed', { name }) : t('dashboard.activity.closed'), detail }
    default:
      if (!entry.previousStatus) {
        return { title: named ? t('dashboard.activity.createdNamed', { name }) : t('dashboard.activity.created'), detail }
      }
      return { title: named ? t('dashboard.activity.activeNamed', { name }) : t('dashboard.activity.active'), detail }
  }
}

function ReturnedRow({ report }) {
  const returned = report.statusHistory.findLast?.((item) => item.status === REPORT_STATUSES.RETURNED)
  const photo = primaryPhoto(report)
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })

  return (
    <li>
      <Link to={`/pet/${report.id}`} className="group flex items-center gap-4 rounded-[1.25rem] bg-panel/70 p-2.5 hover:bg-panel">
        {photo?.url ? (
          <img src={photo.url} alt="" loading="lazy" className="size-24 shrink-0 rounded-[1.1rem] bg-surface-muted object-cover shadow-card" />
        ) : (
          <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-card bg-panel text-accent-hover">
            <PawPrint size={24} />
          </span>
        )}
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-lg font-extrabold text-fg group-hover:underline">{name}</span>
          <span className="text-sm font-semibold text-success-ink">{t('cases.state.returned')}</span>
          {returned && <span className="text-sm text-fg-muted">{t('desk.returnedOn', { date: formatDate(returned.createdAt) })}</span>}
        </span>
      </Link>
    </li>
  )
}

/** A brand-new account: what Paws&Found does, and the two ways to begin. */
function NewAccount() {
  return (
    <section aria-labelledby="new-heading" className="relative isolate overflow-hidden rounded-[1.75rem] bg-[linear-gradient(135deg,var(--color-warm-band),var(--color-seafoam))] p-6 ring-1 ring-black/5 sm:p-10">
      <svg aria-hidden="true" viewBox="0 0 400 200" fill="none" className="pointer-events-none absolute -right-10 bottom-0 -z-10 hidden w-[28rem] md:block">
        <path d="M4 190C80 186 120 110 200 126S330 60 396 10" className="stroke-accent" strokeWidth="2.5" strokeDasharray="5 8" strokeLinecap="round" />
      </svg>
      <div className="max-w-2xl">
        <h2 id="new-heading" className="text-[2rem] leading-tight font-bold tracking-tight text-fg">{t('desk.newTitle')}</h2>
        <p className="mt-2 text-lg text-fg">{t('desk.newLead')}</p>
        <ol className="mt-6 flex flex-col gap-3">
          {tList('desk.newSteps').map((step, index) => (
            <li key={step} className="flex items-start gap-3 text-fg">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-panel font-bold text-brand-hover shadow-card">{index + 1}</span>
              <span className="pt-1">{step}</span>
            </li>
          ))}
        </ol>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button as={Link} to="/report/lost" variant="accent" size="lg">
            <TriangleAlert size={18} aria-hidden="true" />
            {t('nav.reportLost')}
          </Button>
          <Button as={Link} to="/report/found" size="lg">
            <HandHeart size={18} aria-hidden="true" />
            {t('nav.reportFound')}
          </Button>
        </div>
      </div>
    </section>
  )
}
