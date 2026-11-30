import { useCallback, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  ArrowLeftRight,
  CalendarDays,
  Check,
  ChevronDown,
  Flag,
  HandHeart,
  Link as LinkIcon,
  Lock,
  MapPin,
  Pencil,
  Printer,
  Search,
  SearchX,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { Button, Container, EmptyState, LoadingSkeleton, Textarea } from '@/components/ui'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Avatar } from '@/components/Avatar'
import { RouteOrnament } from '@/components/Ornament'
import { PatternVeil } from '@/components/PatternVeil'
import { PageHeader } from '@/components/PageHeader'
import { Breadcrumb } from '@/components/Breadcrumb'
import { MatchCard } from '@/components/MatchCard'
import { ReportMap } from '@/components/LazyMaps'
import { ReportTypeBadge } from '@/components/ReportTypeBadge'
import { StatusBadge } from '@/components/StatusBadge'
import { PublicationPanel } from '@/components/PublicationPanel'
import { RevisionPanel } from '@/components/RevisionPanel'
import { TriagePanel } from '@/components/TriagePanel'
import { VisualMatchesPanel } from '@/components/VisualMatchesPanel'
import { CaseEnvironment, GateEnvironment, NameRoute } from '@/components/report-detail/CaseEnvironment'
import { CaseGallery } from '@/components/report-detail/CaseGallery'
import { CaseProgress } from '@/components/report-detail/CaseProgress'
import { useAiMode } from '@/hooks/useAiMode'
import { Timeline } from '@/components/Timeline'
import { FlagReportDialog } from '@/components/FlagReportDialog'
import { HistoricalNote } from '@/components/MatchComparison'
import {
  MATCH_STATUS_LABELS,
  PET_SEX_LABELS,
  PET_SIZE_LABELS,
  PUBLICATION_STATUSES,
  REPORT_STATUSES,
  REPORT_TYPES,
  colourLabel,
  isRuledOut,
  speciesLabel,
  wasWithdrawn,
} from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { NotFoundError, matchService, petService, userService } from '@/services'
import { formatDate, formatRelativeTime, formatTime12Hour } from '@/utils/date'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'
import { HandoverNotice } from '@/components/HandoverNotice'
import { Rich } from '@/i18n/Rich'

/** Statuses in which a report is still being searched for (as on My Reports). */
const OPEN_STATUSES = [REPORT_STATUSES.ACTIVE, REPORT_STATUSES.POSSIBLE_MATCH]

/** The page's content width: the same canvas as Explore. */
const PAGE = 'max-w-[92rem]!'

/**
 * What the history says when a reporter closes a report without a reason.
 * Stored with the report, so it stays in English whatever the language
 * showing (Correction 7): what is saved does not depend on who saved it.
 */
const DEFAULT_CLOSE_REASON = 'Closed by the reporter.'

/**
 * The central case page for one report.
 *
 * Privacy (CLAUDE.md §14): the reporter's phone and email appear only if they
 * chose to share them, the location is the approximate area they described, and
 * staff notes on a match are never rendered here.
 *
 * @param {Object} props
 * @param {string|null} props.role  Current demo role, or null when signed out.
 */
export function PetDetailPage({ role }) {
  // V2 Phase 3: whether to offer the AI panels at all.
  const aiMode = useAiMode()
  const { id } = useParams()
  const location = useLocation()
  const [isFlagOpen, setIsFlagOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [finishing, setFinishing] = useState(null) // 'returned' | 'closed' | null
  const [isFinishing, setIsFinishing] = useState(false)
  const [finishError, setFinishError] = useState(null)
  const [closeReason, setCloseReason] = useState('')
  // What a review decision just did. Kept here, not in the panel: the report
  // reloads after the decision, which remounts the panel.
  const [publicationNotice, setPublicationNotice] = useState(null)
  const [revisionNotice, setRevisionNotice] = useState(null)
  // Visual similarity per report, handed up by the visual matches panel so
  // each pairing can show its own (the panel then lists only the others).
  const [visualCandidates, setVisualCandidates] = useState([])
  const openFinish = (kind) => {
    setFinishError(null)
    setCloseReason('')
    setFinishing(kind)
  }

  const loadCase = useCallback(async () => {
    const report = await petService.getReportById(id)

    const [matches, currentUser] = await Promise.all([
      matchService.getMatchesForReport(report.id),
      userService.getCurrentUser(),
    ])

    // Each match points at one other report — the other half of the pair.
    const counterparts = await Promise.all(
      matches.map((match) =>
        petService.getReportById(
          match.lostReportId === report.id ? match.foundReportId : match.lostReportId,
        ),
      ),
    )

    // The reporter and the names on the case history both arrive with the
    // report itself. The API decides what of a reporter's contact details may
    // be shown, so the page must not look them up separately — that would
    // route around the privacy rule (CLAUDE.md §14).
    const reporter = report.reporter ?? { full_name: t('detail.unknown'), phone: null, email: null }
    const actorNames = Object.fromEntries(
      report.statusHistory
        .filter((entry) => entry.actorName)
        .map((entry) => [entry.actorId, entry.actorName]),
    )

    return { report, reporter, matches, counterparts, currentUser, actorNames }
  }, [id])

  const { data, error, isLoading, reload } = useAsync(loadCase)

  // Stable single-item array, so the map does not re-centre on every render.
  const mapReports = useMemo(() => (data ? [data.report] : []), [data])

  if (isLoading) return <DetailSkeleton />

  // A guest reached a report from a card or a map pin. The list and the map are
  // public; the full report is for members (the API answers 401), so say so
  // and offer the way in. Sign-in brings them back here afterwards.
  if (error?.payload?.code === 'auth_required') {
    return <SignInGate from={location.pathname} />
  }

  if (error) {
    // A missing report and a broken server are different things, and used to
    // look identical here. Telling somebody whose pet is missing that their
    // report "does not exist" because the server is down is both wrong and
    // frightening, so the two are now separated.
    const missing = error instanceof NotFoundError

    return (
      <Container width="prose" className="flex flex-col gap-6">
        <PageHeader title={missing ? t('detail.notFound') : t('detail.loadFailed')} />
        <EmptyState
          icon={missing ? SearchX : TriangleAlert}
          title={missing ? t('detail.missing') : t('detail.ourEnd')}
          description={missing ? t('detail.missingBody') : t('detail.ourEndBody')}
          action={
            missing ? (
              <Button as={Link} to="/explore" variant="secondary">
                {t('detail.browseAll')}
              </Button>
            ) : (
              <Button onClick={reload} variant="secondary">
                {t('detail.tryAgain')}
              </Button>
            )
          }
        />
      </Container>
    )
  }

  const { report, reporter, matches, counterparts, currentUser, actorNames } = data
  const isOwner = Boolean(currentUser) && currentUser.id === report.reporterId
  // Not published: waiting for review, not approved, or removed (Correction
  // 4). Only its reporter and coordinators get this far — the API answers
  // 404 to anybody else — and none of the public's actions apply to it.
  const isPublished = report.publicationStatus === PUBLICATION_STATUSES.PUBLISHED
  // Set by the edit form when the details saved but a photo change did not.
  const photoWarning = location.state?.photoWarning
  const isFound = report.reportType === REPORT_TYPES.FOUND
  const heading = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })

  // Passing a report around is how a search actually spreads, so this uses
  // the phone's own share sheet where there is one — into a group chat, which
  // is where the neighbours are — and falls back to the clipboard everywhere
  // else. A cancelled share is not an error.
  const shareLink = async () => {
    const url = window.location.href

    if (navigator.share) {
      try {
        await navigator.share({ title: `${heading} · Paws&Found`, url })
        return
      } catch (caught) {
        if (caught?.name === 'AbortError') return
      }
    }

    await navigator.clipboard?.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // Finishing a case is one-way: a returned or closed report can no longer be
  // edited or reopened, and any possible match still open on it is withdrawn.
  // So both actions ask first, show that they are working, and say so if they
  // fail — they used to fire on the first click, silently.
  const finish = async () => {
    setIsFinishing(true)
    setFinishError(null)
    try {
      if (finishing === 'returned') {
        await matchService.markReportReturned(report.id, currentUser.id)
      } else {
        await petService.updateReportStatus(report.id, REPORT_STATUSES.CLOSED, {
          actorId: currentUser.id,
          note: closeReason.trim() || DEFAULT_CLOSE_REASON,
        })
      }
      setFinishing(null)
      reload()
    } catch (caught) {
      setFinishError(caught instanceof Error ? caught : new Error(String(caught)))
    } finally {
      setIsFinishing(false)
    }
  }

  // Report Detail "photo-led search story" (2026-11-16, Kyle and Elara's
  // mockup). Who sees what is unchanged; what changed is the order and the
  // weight: the photograph and the facts somebody checks first open the
  // page, then the story, the place, the possible matches and the record.
  const isStaffOrAdmin = ['staff', 'admin'].includes(currentUser?.role)
  const isOpen = OPEN_STATUSES.includes(report.status)
  const isResolved = report.status === REPORT_STATUSES.RETURNED || report.status === REPORT_STATUSES.CLOSED
  // The public's next step: file the opposite report. Not for the reporter,
  // not for coordinators (they act through their own panels), not once the
  // search has ended.
  const showPublicCta = isPublished && !isOwner && !isStaffOrAdmin && isOpen
  const canReturn = isOwner && isPublished && isOpen
  const canClose = isOwner && isPublished && report.status !== REPORT_STATUSES.CLOSED
  // The same rule as My Reports (Correction 4, V2 Phase 1).
  const canEdit = isOwner && ((isPublished && isOpen) || report.publicationStatus === PUBLICATION_STATUSES.REJECTED)
  const showVisual = aiMode !== 'off' && isPublished && (isOwner || isStaffOrAdmin)
  // A possible match the viewer is not part of: say that one is being
  // checked, show nothing of it.
  const reviewingElsewhere = report.status === REPORT_STATUSES.POSSIBLE_MATCH && matches.length === 0
  const showMatches = matches.length > 0 || showVisual
  const tone = !isPublished
    ? 'muted'
    : report.status === REPORT_STATUSES.RETURNED
      ? 'resolved'
      : report.status === REPORT_STATUSES.CLOSED
        ? 'muted'
        : isFound
          ? 'found'
          : 'lost'
  const visualById = Object.fromEntries(visualCandidates.map((candidate) => [candidate.report_id, candidate]))
  const sex = report.sex && report.sex !== 'unknown' ? PET_SEX_LABELS[report.sex] : null
  const kindLine = [speciesLabel(report.species), report.breed, sex].filter(Boolean).join(' · ')
  const colours = [report.primaryColor, report.secondaryColor].filter(Boolean).map(colourLabel).join(' & ')
  const lookLine = [colours, report.size && PET_SIZE_LABELS[report.size]].filter(Boolean).join(' · ')
  const wearsCollar = report.hasCollar === true || report.hasCollar === 'yes'
  const when = [
    formatDate(report.incidentDate),
    report.incidentTime && t('detail.aroundTime', { time: formatTime12Hour(report.incidentTime) }),
  ].filter(Boolean).join(' · ')
  const reportedWhen = report.createdAt ? formatRelativeTime(report.createdAt) : ''
  const ctaTo = isFound ? '/report/lost' : '/report/found'
  const ctaLabel = isFound ? t('nav.reportLost') : t('nav.reportFound')
  const CtaIcon = isFound ? SearchX : HandHeart

  return (
    <div className="-mt-8 flex flex-col">
      <title>{`${heading} · Paws&Found`}</title>

      <ConfirmDialog
        isOpen={Boolean(finishing)}
        title={
          finishing === 'returned'
            ? isFound
              ? t('detail.returnFoundTitle')
              : t('detail.returnTitle', { name: heading })
            : t('detail.closeTitle', { name: heading })
        }
        confirmLabel={
          finishing === 'returned'
            ? isFound
              ? t('detail.markReturnedOwner')
              : t('detail.markReturned')
            : t('detail.closeReport')
        }
        cancelLabel={t('publication.goBack')}
        tone={finishing === 'returned' ? 'primary' : 'danger'}
        isBusy={isFinishing}
        error={finishError}
        onCancel={() => !isFinishing && setFinishing(null)}
        onConfirm={finish}
      >
        {finishing === 'returned' ? (
          <>
            {/* A finder marks their own report finished, perhaps because the
                owner turned up some other way. It is the report's lifecycle,
                not a pairing's: nothing here says which owner, and a pairing a
                coordinator ruled out stays ruled out. */}
            {isFound && <p>{t('detail.returnFoundBody')}</p>}
            <p>{t('detail.returnBody')}</p>
          </>
        ) : (
          <>
            <p>{t('detail.closeBody')}</p>
            <Textarea
              label={t('detail.reasonOptional')}
              value={closeReason}
              onChange={(event) => setCloseReason(event.target.value)}
              rows={2}
              maxLength={255}
              hint={t('detail.reasonHint', { reason: DEFAULT_CLOSE_REASON })}
            />
          </>
        )}
      </ConfirmDialog>

      {/* ------------------------------------------------ the case's controls */}
      {/* Coordinators and administrators: their workflow (publication,
          revisions, review hints) in one quiet band above the case, never the
          public's call to action. For the reporter the same panels appear
          only when they have something to say (a pending review, a revision);
          otherwise the band is empty and not drawn. */}
      <section
        aria-label={isStaffOrAdmin ? t('detail.coordinatorBand') : undefined}
        className={cn('border-b border-brand/10 has-[[data-detail-actions]:empty]:hidden', isStaffOrAdmin ? 'bg-surface-alt' : 'bg-surface')}
      >
        <Container className={cn(PAGE, 'flex flex-col gap-3 pt-12 pb-6')}>
          {isStaffOrAdmin && <p className="text-sm font-semibold text-brand-hover">{t('detail.coordinatorBand')}</p>}
          <div className="grid gap-4 empty:hidden lg:grid-cols-2" data-detail-actions>
            <PublicationPanel
              report={report}
              viewer={currentUser}
              // Keyed to the report, so it never follows somebody to another one.
              notice={publicationNotice?.reportId === report.id ? publicationNotice.message : null}
              onChanged={(message) => {
                setPublicationNotice({ reportId: report.id, message })
                reload()
              }}
            />
            {/* Changes to a published report waiting for a Pet Coordinator (V2
                Phase 1). Only the reporter, coordinators and administrators are
                sent a revision, so for anybody else this renders nothing. */}
            <RevisionPanel
              report={report}
              viewer={currentUser}
              notice={revisionNotice?.reportId === report.id ? revisionNotice.message : null}
              onChanged={(message) => {
                setRevisionNotice({ reportId: report.id, message })
                reload()
              }}
            />
            {aiMode !== 'off' && currentUser?.role === 'staff' && report.publicationStatus === 'pending_review' && (
              <TriagePanel report={report} />
            )}
          </div>
        </Container>
      </section>

      {/* ------------------------------------------------------ the opening */}
      <section className="relative isolate overflow-hidden" aria-labelledby="case-name">
        {/* Bold pass: the pet's own photograph, blurred into a colour field, so
            every report opens in its own colours. Decoration only. */}
        {(report.photos?.find((p) => p.isPrimary) ?? report.photos?.[0])?.url && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-20 overflow-hidden">
            <img
              src={(report.photos.find((p) => p.isPrimary) ?? report.photos[0]).url}
              alt=""
              className="size-full scale-125 object-cover opacity-40 blur-3xl saturate-150"
            />
            <span className="absolute inset-0 bg-gradient-to-b from-surface/40 via-surface/70 to-surface" />
          </span>
        )}
        <CaseEnvironment tone={tone} />

        <Container className={cn(PAGE, 'flex flex-col gap-5 pt-6 pb-10 sm:pt-8 sm:pb-16 lg:pb-24')}>
          {location.state?.revisionSaved && isOwner && (
            <p role="status" className="rounded-control bg-panel/80 px-4 py-3 text-sm text-fg ring-1 ring-border">
              {t('revision.saved')}
            </p>
          )}
          {photoWarning && isOwner && (
            <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-fg">
              {t('detail.photoWarning', { message: photoWarning })}
            </p>
          )}

          <Breadcrumb
            items={[
              { label: t('nav.home'), to: '/' },
              { label: t('nav.explore'), to: '/explore' },
              { label: heading },
            ]}
          />

          <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start md:gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14 xl:gap-20">
            <div className="lg:pt-2">
              <CaseGallery photos={report.photos} petLabel={heading} />
            </div>

            <div className="flex min-w-0 flex-col gap-6 sm:pt-2">
              <div className="flex min-w-0 flex-col gap-4">
                {!isPublished && <NotPublicNotice publication={report.publicationStatus} />}

                <div className="flex flex-wrap items-center gap-2">
                  <ReportTypeBadge reportType={report.reportType} />
                  {isPublished && report.status !== REPORT_STATUSES.ACTIVE && <StatusBadge status={report.status} />}
                </div>

                <div>
                  <h1
                    id="case-name"
                    className={cn(
                      'flex items-start gap-2 leading-[0.95] font-bold tracking-[-0.035em] text-balance text-fg',
                      // A long name ("Dog (name unknown)") steps down a size.
                      heading.length > 12 ? 'text-[2.5rem] sm:text-[3rem] xl:text-[3.5rem]' : 'text-[3rem] sm:text-[3.75rem] xl:text-[4.75rem]',
                    )}
                  >
                    {heading}
                    {showPublicCta && (
                      <span className="relative mt-1 shrink-0">
                        <Spark className={cn('w-7 sm:w-9', isFound ? 'text-brand' : 'text-accent')} />
                        <NameRoute kind={isFound ? 'found' : 'lost'} />
                      </span>
                    )}
                  </h1>
                  {kindLine && <p className="mt-3 text-lg text-fg">{kindLine}</p>}
                  {lookLine && <p className="text-lg text-fg-muted">{lookLine}</p>}
                </div>

                {showPublicCta && (
                  <p className={cn('text-xl font-bold', isFound ? 'text-found' : 'text-lost')}>
                    <span
                      className={cn(
                        'box-decoration-clone px-1',
                        isFound
                          ? 'bg-[linear-gradient(transparent_52%,var(--color-seafoam-strong)_52%)]'
                          : 'bg-[linear-gradient(transparent_52%,var(--color-accent-soft)_52%)]',
                      )}
                    >
                      {isFound
                        ? t('detail.helpFound', { name: report.petName ?? t('detail.thisPet') })
                        : t('detail.helpLost', { name: report.petName ?? t('detail.them') })}
                    </span>
                  </p>
                )}
              </div>

              <div className="flex min-w-0 flex-col gap-6">
                {(report.distinctiveMarkings || wearsCollar) && (
                  <LookFor markings={report.distinctiveMarkings} collar={wearsCollar} found={isFound} />
                )}

                <div className="flex flex-col gap-1">
                  <p className="text-sm font-semibold text-fg-muted">{isFound ? t('detail.foundNear') : t('detail.seenNear')}</p>
                  <p className="flex items-start gap-2 text-lg leading-snug font-semibold text-fg">
                    <MapPin size={18} className="mt-1 shrink-0 text-brand" aria-hidden="true" />
                    {report.location.label || report.location.city}
                  </p>
                  {report.location.label && (
                    <p className="pl-[1.625rem] text-fg-muted">
                      {report.location.city}, {report.location.province}
                    </p>
                  )}
                  <p className="mt-1 flex items-start gap-2 text-fg">
                    <CalendarDays size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
                    {when}
                  </p>
                  {reportedWhen && (
                    <p className="pl-[1.625rem] text-sm text-fg-muted">{t('detail.reportedWhen', { when: reportedWhen })}</p>
                  )}
                </div>

                {/* The public's next step (the phone has it in a bar instead). */}
                {showPublicCta && (
                  <div className="hidden flex-col gap-3 lg:flex">
                    <p className="text-lg font-semibold text-fg">
                      {isFound ? t('detail.yoursTitle') : t('detail.seenTitle', { name: report.petName ?? t('detail.thisPet') })}
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <Button as={Link} to={ctaTo} size="lg">
                        <CtaIcon size={18} aria-hidden="true" />
                        {ctaLabel}
                      </Button>
                      <Button variant="secondary" onClick={shareLink}>
                        <LinkIcon size={16} aria-hidden="true" />
                        {copied ? t('detail.copied') : t('detail.share')}
                      </Button>
                      <Button as={Link} to={`/pet/${report.id}/poster`} variant="ghost">
                        <Printer size={16} aria-hidden="true" />
                        {t('detail.poster.link')}
                      </Button>
                    </div>
                    <p className="max-w-md text-sm text-fg-muted">{isFound ? t('detail.yoursBody') : t('detail.seenBody')}</p>
                  </div>
                )}

                {isOwner && (
                  <div className="flex flex-col gap-3 border-t border-fg/10 pt-4">
                    <h2 className="font-semibold text-fg">{t('detail.yourReport')}</h2>
                    <div className="flex flex-wrap gap-2">
                      {canReturn && (
                        <Button onClick={() => openFinish('returned')}>
                          <Check size={16} aria-hidden="true" />
                          {isFound ? t('detail.markReturnedOwner') : t('detail.markReturned')}
                        </Button>
                      )}
                      {canEdit && (
                        <Button as={Link} to={`/dashboard/reports/${report.id}/edit`} variant="secondary">
                          <Pencil size={16} aria-hidden="true" />
                          {t('common.edit')}
                        </Button>
                      )}
                      {matches.length > 0 && (
                        <Button as="a" href="#matches" variant="secondary">
                          {t('detail.viewMatches', { count: matches.length })}
                        </Button>
                      )}
                      {canClose && (
                        <Button variant="ghost" onClick={() => openFinish('closed')}>
                          {t('detail.closeThis')}
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {isPublished && isResolved && (
                  <p className="flex items-start gap-2.5 text-lg font-semibold text-fg">
                    <Check size={20} className="mt-1 shrink-0 text-success" aria-hidden="true" />
                    {report.status === REPORT_STATUSES.RETURNED ? t('detail.returnedNote') : t('detail.closedNote')}
                  </p>
                )}
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* -------------------------------------------------------- the story */}
      <section aria-labelledby="story-heading" className="relative isolate overflow-hidden">
        <PatternVeil className="opacity-60" />
        <RouteOrnament tone="amber" size={560} strength={1.6} className="-top-10 -left-48" />
        <Container className={cn(PAGE, 'grid gap-8 pt-4 pb-10 sm:pb-14 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-16 lg:pt-6 lg:pb-20')}>
          <div>
            <h2 id="story-heading" className="text-[1.75rem] font-extrabold tracking-tight text-brand-deep sm:text-[2.1rem]">
              {isFound ? t('detail.finderSaid') : t('detail.whatHappened')}
            </h2>
            {/* The reporter's own words, set as the feature of the section:
                an amber rule and a larger measure, never reworded. */}
            <blockquote className="relative mt-5 max-w-[62ch] border-l-4 border-accent pl-5 sm:pl-7">
              <span aria-hidden="true" className="pointer-events-none absolute -top-6 -left-1 font-serif text-[5rem] leading-none text-accent/25 select-none sm:-left-2">
                &ldquo;
              </span>
              <p className="relative text-lg leading-relaxed text-fg sm:text-xl sm:leading-relaxed">{report.description}</p>
            </blockquote>
            {/* Under the story rather than in the side card, so a short story
                does not leave the column empty beside a tall card. */}
            {isPublished && <CaseProgress report={report} className="mt-8 max-w-3xl rounded-card bg-panel/80 p-5 ring-1 ring-border sm:p-6" />}
          </div>

          <div className="flex flex-col divide-y divide-border rounded-card bg-panel p-5 text-sm shadow-card ring-1 ring-border sm:p-6 [&>*+*]:pt-5 [&>*:not(:last-child)]:pb-5">
            {isFound && report.condition && (
              <div>
                <h3 className="font-semibold text-fg-muted">{t('detail.conditionFound')}</h3>
                <p className="mt-1 text-base text-fg">{report.condition}</p>
              </div>
            )}
            {reviewingElsewhere && (
              <div>
                <h3 className="font-semibold text-fg-muted">{t('detail.possibleMatches')}</h3>
                <p className="mt-1 flex items-start gap-2 text-base text-fg">
                  <Search size={17} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
                  {t('detail.reviewingMatch')}
                </p>
              </div>
            )}
            <div>
              <h3 className="font-semibold text-fg-muted">{t('detail.reportedBy')}</h3>
              <p className="mt-2 flex items-center gap-2.5 text-base font-semibold text-fg">
                <Avatar name={reporter.full_name} size="sm" />
                {reporter.full_name}
              </p>
              {/* No phone number, ever (Correction 3): the API does not send
                  one, and nothing here would show it if it did. */}
              {report.contactPreferences.showEmail && (
                <a href={`mailto:${reporter.email}`} className="mt-1 block break-all text-brand-hover hover:underline">
                  {reporter.email}
                </a>
              )}
              <p className="mt-1 text-fg-muted">
                {report.contactPreferences.allowPlatformContact
                  ? t('detail.viaCoordinator')
                  : !report.contactPreferences.showEmail && t('detail.noContact')}
              </p>
            </div>
          </div>
        </Container>
      </section>

      {/* ------------------------------------------------------- the place */}
      <section aria-labelledby="where-heading" className="relative isolate overflow-hidden bg-seafoam">
        <svg aria-hidden="true" viewBox="0 0 1200 400" fill="none" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 size-full">
          {['M0 300C200 250 380 320 600 270S980 180 1200 220', 'M0 120C240 80 420 160 640 110S1000 40 1200 70', 'M0 380C260 350 520 390 760 360S1060 320 1200 340'].map((d) => (
            <path key={d} d={d} className="stroke-brand/10" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <Container className={cn(PAGE, 'grid gap-6 py-10 sm:gap-8 sm:py-14 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.35fr)] lg:items-center lg:gap-14 lg:py-20')}>
          <div className="flex flex-col gap-2">
            <h2 id="where-heading" className="text-[1.75rem] font-extrabold tracking-tight text-brand-deep sm:text-[2.1rem]">
              {isFound ? t('detail.whereFound') : t('reportForm.review.whereLost')}
            </h2>
            <p className="mt-2 hidden text-xl font-semibold text-fg sm:block">{report.location.label || report.location.city}</p>
            <p className="hidden text-fg-muted sm:block">
              {report.location.city}, {report.location.province}
            </p>
            <p className="hidden text-fg sm:block">{when}</p>
            <p className="flex max-w-sm items-start gap-2.5 text-sm text-fg-muted sm:mt-4">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-fg">{t('detail.approxArea')}</strong> {t('detail.circle')}
              </span>
            </p>
          </div>
          {/* The circle makes the imprecision visible: this is the area the
              reporter described, rounded on the server, not an address. */}
          <ReportMap reports={mapReports} showApproximateArea height="h-72 sm:h-80 lg:h-[24rem]" className="rounded-environment shadow-card" />
        </Container>
      </section>

      {/* -------------------------------------------- the possible matches */}
      {showMatches && (
        <section id="matches" aria-labelledby="matches-heading" className="scroll-mt-24 bg-warm-band">
          <Container className={cn(PAGE, 'flex flex-col gap-6 py-14 lg:py-20')}>
            <div className="max-w-2xl">
              <h2 id="matches-heading" className="text-[1.75rem] font-extrabold tracking-tight text-brand-deep sm:text-[2.1rem]">
                {t('detail.possibleMatches')}
              </h2>
              {matches.length > 0 && <p className="mt-2 text-fg-muted">{t('detail.possibleMatchesBody')}</p>}
            </div>

            {matches.length > 0 && (
              <>
                <HandoverNotice />
                <ul className="flex flex-col divide-y divide-border-strong/50 border-y border-border-strong/50">
                  {matches.map((match, index) => (
                    <PossibleMatchRow
                      key={match.id}
                      report={report}
                      match={match}
                      counterpart={counterparts[index]}
                      visual={visualById[counterparts[index]?.id]}
                    />
                  ))}
                </ul>
                {report.status === REPORT_STATUSES.RETURNED && <p className="text-sm text-success">{t('detail.reunited')}</p>}
              </>
            )}

            {showVisual && <VisualMatchesPanel report={report} bare hidePaired onLoaded={setVisualCandidates} />}
          </Container>
        </section>
      )}

      {/* ------------------------------------------------------ the record */}
      <section aria-label={t('detail.record')}>
        <Container className={cn(PAGE, 'flex flex-col gap-6 py-12 lg:py-16')}>
          {report.statusHistory.length > 0 && (
            // Native disclosure (Modern Web Guidance: accordion). Open for the
            // reporter and coordinators, who work with it; closed for others.
            <details open={isOwner || isStaffOrAdmin} className="group max-w-3xl rounded-card bg-panel px-5 shadow-card ring-1 ring-border sm:px-6">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 text-lg font-bold text-brand-deep [&::-webkit-details-marker]:hidden">
                {t('detail.history')}
                <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-brand transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <div className="border-t border-border pt-4 pb-6">
                <p className="mb-4 text-sm text-fg-muted">{t('detail.historyHint')}</p>
                <Timeline entries={report.statusHistory} actorNames={actorNames} />
              </div>
            </details>
          )}

          {isPublished && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {!showPublicCta && (
                <Button variant="secondary" size="sm" onClick={shareLink}>
                  <LinkIcon size={15} aria-hidden="true" />
                  {copied ? t('detail.copied') : t('detail.share')}
                </Button>
              )}
              <Button as={Link} to={`/pet/${report.id}/poster`} variant="ghost" size="sm">
                <Printer size={15} aria-hidden="true" />
                {t('detail.poster.link')}
              </Button>
              {role ? (
                <Button variant="ghost" size="sm" onClick={() => setIsFlagOpen(true)}>
                  <Flag size={15} aria-hidden="true" />
                  {t('flag.title')}
                </Button>
              ) : (
                <p className="text-fg-muted">
                  <Rich
                    k="detail.signInToFlag"
                    tags={{ link: (text) => <Link to="/login" className="text-brand underline">{text}</Link> }}
                  />
                </p>
              )}
              <span className="text-fg-muted">{t('detail.lastUpdated', { date: formatDate(report.updatedAt) })}</span>
            </div>
          )}
        </Container>

      </section>

      {/* Phones and tablets: the public's next step stays in reach. Sticky
          inside the page's wrapper, so it never covers the footer, and clear
          of the home indicator. */}
      {showPublicCta && (
        <div className="sticky bottom-0 z-30 border-t border-border bg-panel/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-2">
            <Button as={Link} to={ctaTo} className="flex-1">
              <CtaIcon size={17} aria-hidden="true" />
              {ctaLabel}
            </Button>
            <Button variant="secondary" onClick={shareLink} aria-label={t('detail.share')} className="shrink-0 px-3.5">
              {copied ? <Check size={17} aria-hidden="true" /> : <LinkIcon size={17} aria-hidden="true" />}
            </Button>
          </div>
        </div>
      )}

      {currentUser && <FlagReportDialog isOpen={isFlagOpen} onClose={() => setIsFlagOpen(false)} reportId={report.id} />}
    </div>
  )
}

/**
 * "Look for": the reporter's own words about what sets this animal apart,
 * exactly as written (never split or reworded), and a collar when one was
 * recorded. The strongest recognition clue, so it sits in the opening.
 */
function LookFor({ markings, collar, found }) {
  return (
    <section aria-labelledby="look-for" className="relative pt-3">
      <h2
        id="look-for"
        className="absolute top-0 left-4 z-10 inline-flex -rotate-2 items-center gap-1.5 rounded-pill bg-brand-hover px-3 py-1 text-xs font-bold tracking-[0.08em] text-fg-inverted uppercase shadow-card"
      >
        <Search size={13} aria-hidden="true" />
        {t('detail.lookFor')}
      </h2>
      <div className={cn('rounded-[1.6rem_0.9rem_1.6rem_0.8rem] border-l-[6px] px-5 pt-7 pb-5 shadow-card', found ? 'border-brand bg-seafoam-strong/70' : 'border-accent bg-accent-soft')}>
        {markings && <p className="font-display text-xl leading-snug font-bold text-fg sm:text-2xl">“{markings}”</p>}
        {collar && (
          <span className={cn('inline-flex rounded-pill bg-panel px-3 py-1 text-sm font-semibold text-fg ring-1 ring-border-strong', markings && 'mt-3')}>
            {t('detail.wearsCollar')}
          </span>
        )}
      </div>
    </section>
  )
}

/** A short amber (or teal) spark beside the name, as in the mockup. */
function Spark({ className }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={className}>
      <path d="M8 28 18 22M14 8l6 10M30 10l-4 12" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

/**
 * A report that is not public, for its reporter or a coordinator. Muted, not
 * alarming, but never passing for a live listing.
 */
function NotPublicNotice({ publication }) {
  return (
    <p className="flex items-start gap-2.5 rounded-control border-l-4 border-fg-muted bg-panel/80 px-4 py-3 font-semibold text-fg">
      <Lock size={18} className="mt-0.5 shrink-0 text-fg-muted" aria-hidden="true" />
      {t(`detail.notPublic.${publication}`)}
    </p>
  )
}

/**
 * What a guest sees instead of a report: the same family of page, and
 * nothing of the report in it. The card or pin they followed showed a photo,
 * the kind of pet, the area and the date; the rest is for signed-in members
 * (enforced by the API, which answers 401 here).
 */
function SignInGate({ from }) {
  return (
    <section className="relative isolate -mt-8 flex min-h-[calc(100dvh-9rem)] items-center overflow-hidden">
      <GateEnvironment />
      <title>{`${t('detail.gateTitle')} · Paws&Found`}</title>
      <Container className={cn(PAGE, 'py-16')}>
        <div className="max-w-xl">
          <h1 className="text-[2.5rem] leading-tight font-bold tracking-tight text-fg sm:text-[3.25rem]">{t('detail.gateTitle')}</h1>
          <p className="mt-3 text-lg font-semibold text-fg">{t('detail.gateHeading')}</p>
          <p className="mt-2 text-fg-muted">{t('detail.gateBody')}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {/* `from` is what LoginPage returns to after a successful sign-in. */}
            <Button as={Link} to="/login" state={{ from }} size="lg">
              {t('auth.login.title')}
            </Button>
            <Button as={Link} to="/register" variant="secondary" size="lg">
              {t('auth.register.title')}
            </Button>
          </div>
          <Link to="/explore" className="mt-6 inline-block text-sm font-semibold text-brand-hover hover:underline">
            {t('detail.backToAll')}
          </Link>
        </div>
      </Container>
    </section>
  )
}

/**
 * One pairing as a photographic spread: this pet and the other, side by
 * side, then the two numbers kept apart and named the same way everywhere:
 * the match score (the rules) and, when it was computed, the visual
 * similarity with what it was based on. The full comparison opens in place.
 * Always "possible": a Pet Coordinator verifies before anything is arranged.
 */
function PossibleMatchRow({ report, match, counterpart, visual }) {
  const [open, setOpen] = useState(false)
  const isLost = report.reportType === REPORT_TYPES.LOST
  const own = report.photos?.find((item) => item.isPrimary) ?? report.photos?.[0]
  const photo = counterpart?.photos?.find((item) => item.isPrimary) ?? counterpart?.photos?.[0]
  // The same words the full card uses: a withdrawn pairing says so, and a
  // ruled-out one is marked as history (ui_regressions WITHDRAWN-2, HISTORY-3).
  const isHistory = !match.isSuggestion && isRuledOut(match.status)
  const statusLabel = wasWithdrawn(match.status, isLost ? report : counterpart, isLost ? counterpart : report)
    ? t('matching.withdrawn')
    : MATCH_STATUS_LABELS[match.status]
  const name = counterpart?.petName
    || [t(`labels.reportType.${counterpart?.reportType ?? 'found'}`), speciesLabel(counterpart?.species)].filter(Boolean).join(' · ')

  return (
    <li className="flex flex-col gap-4 py-6">
      <div className="flex flex-wrap items-center gap-4 sm:gap-6">
        <div className="flex shrink-0 items-center" aria-hidden="true">
          <img src={own?.url ?? photoPlaceholder} alt="" loading="lazy" className="size-20 rounded-card object-cover shadow-card ring-4 ring-warm-band sm:size-28" />
          <span className="z-10 -mx-3 flex size-8 items-center justify-center rounded-full bg-panel text-fg-muted shadow-card">
            <ArrowLeftRight size={15} />
          </span>
          <img src={photo?.url ?? photoPlaceholder} alt="" loading="lazy" className="size-20 rounded-card object-cover shadow-raised ring-4 ring-warm-band sm:size-28" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {isHistory && <span className="text-xs text-fg-muted">{t('matching.earlierPairing')}</span>}
          <Link to={`/pet/${counterpart?.id}`} className="truncate text-lg font-semibold text-fg hover:text-brand-hover hover:underline">
            {name}
          </Link>
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <div>
              <dt className="text-fg-muted">{isHistory ? t('matching.compatibilityWhenPaired') : t('visual.traditional')}</dt>
              <dd className="font-semibold text-fg tabular-nums">{t('visual.outOf', { score: match.score })}</dd>
            </div>
            {visual && (
              <div>
                <dt className="text-fg-muted">{t('visual.similarity')}</dt>
                <dd className="font-semibold text-fg tabular-nums">
                  {visual.visual_similarity}%
                  <span className="ml-2 text-xs font-normal text-fg-muted">{t(`visual.basis.${visual.visual_basis}`)}</span>
                </dd>
              </div>
            )}
          </dl>
          {statusLabel && <span className="w-fit rounded-pill bg-panel px-2.5 py-0.5 text-xs font-semibold text-fg ring-1 ring-border">{statusLabel}</span>}
        </div>
        <Button type="button" size="sm" variant="secondary" className="w-full sm:w-auto" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
          {open ? t('visual.hide') : t('visual.compare')}
        </Button>
      </div>
      {isHistory && !open && <HistoricalNote />}
      {open && counterpart && (
        <MatchCard match={match} lostReport={isLost ? report : counterpart} foundReport={isLost ? counterpart : report} />
      )}
      {visual && <p className="text-xs text-fg-muted">{t('visual.notIdentity')}</p>}
    </li>
  )
}

function DetailSkeleton() {
  return (
    <Container className={cn(PAGE, 'flex flex-col gap-6')}>
      <span className="sr-only">{t('detail.loading')}</span>
      <LoadingSkeleton className="h-5 w-56" />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14">
        <LoadingSkeleton className="aspect-4/3 w-full rounded-[1.75rem]" />
        <div className="flex flex-col gap-4">
          <LoadingSkeleton className="h-6 w-24" />
          <LoadingSkeleton className="h-16 w-3/4" />
          <LoadingSkeleton lines={5} />
        </div>
      </div>
    </Container>
  )
}
