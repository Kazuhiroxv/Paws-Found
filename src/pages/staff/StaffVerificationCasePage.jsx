import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, Check, CircleAlert, CircleCheck, CircleX, HeartHandshake, Lock, Mail, Phone, X } from 'lucide-react'
import { Button, LoadingSkeleton, Modal, Textarea } from '@/components/ui'
import { MatchPairCard, MatchStatusBadge, PairingName, StatusStrip } from '@/components/MatchComparison'
import { MATCH_STATUSES_AWAITING_STAFF, wasWithdrawn } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { useAiMode } from '@/hooks/useAiMode'
import { matchService, userService } from '@/services'
import { hasCoordinates } from '@/utils/location'
import { reveal } from '@/utils/reveal'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'
import { StaffHeader } from './StaffHeader'
import { CaseThread } from './StaffCaseThread'
import { loadMatchCase, pairTitle, stageLabel, whoseMove } from './staffReplies'

/**
 * What each decision does, as the confirmation dialogs describe it. The words
 * are `staff.verify.decisions.<kind>`, read when the dialog opens.
 */
const DECISION_VARIANTS = { confirm: 'primary', reject: 'danger' }

/**
 * The ownership-verification workbench (Operations Desk, 2026-11-16): does
 * the evidence support ownership?
 *
 * Case first — the two reports, with the match score and the visual
 * similarity as supporting context, never as proof — then the evidence: the
 * case thread with the reporters' answers. The decision column beside it is
 * the staff-only part: what the system can check, the contact details, the
 * case note, and the three outcomes the server allows. A decided pairing
 * leaves the queue; its outcome stays on this page, with focus moved to it.
 */
export function StaffVerificationCasePage() {
  const { id } = useParams()
  const aiMode = useAiMode()
  const load = useCallback(async () => {
    const found = await loadMatchCase(id, { withVisual: aiMode !== 'off' })
    const [owner, finder] = await Promise.all([
      userService.getUserById(found.lost.reporterId),
      userService.getUserById(found.found.reporterId),
    ])
    return { ...found, owner, finder }
  }, [id, aiMode])
  const { data, error, isLoading, reload } = useAsync(load)
  const [decided, setDecided] = useState(null)
  const decidedRef = useRef(null)
  const back = { to: '/staff/verification', label: t('nav.ownershipVerification') }

  useEffect(() => {
    if (decided) reveal(decidedRef.current)
  }, [decided])

  if (isLoading && !data) {
    return (
      <div className="flex flex-col gap-6">
        <StaffHeader title={t('nav.ownershipVerification')} back={back} />
        <LoadingSkeleton lines={8} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <StaffHeader title={t('nav.ownershipVerification')} back={back} />
        <p role="alert" className="text-sm text-danger">
          {t('staff.verify.failed', { message: errorText(error) })}
        </p>
      </div>
    )
  }

  const { staff, match, lost, found, visual, replies, owner, finder } = data
  const awaiting = MATCH_STATUSES_AWAITING_STAFF.includes(match.status)
  const move = wasWithdrawn(match.status, lost, found) ? 'closed' : whoseMove(match, replies)

  return (
    <div id={`match-${match.id}`} className="flex flex-col gap-6">
      <StaffHeader
        title={pairTitle(lost, found)}
        back={back}
        workload={`${stageLabel(match, lost, found)} · ${t(`staff.matches.move.${move}`)}`}
      />

      {decided && (
        <section ref={decidedRef} tabIndex={-1} aria-label={t('staff.verify.decidedNow')} className="flex scroll-mt-24 flex-col gap-3 outline-none">
          <DecidedStrip lost={lost} found={found} outcome={decided} />
          <Button as={Link} to="/staff/verification" variant="secondary" className="self-start rounded-pill">
            {t('staff.verify.backToQueue')}
          </Button>
        </section>
      )}

      {!awaiting && !decided && (
        <div className="flex flex-col items-start gap-3 rounded-[1.5rem] bg-seafoam px-5 py-4">
          <p className="font-semibold text-fg">{t('staff.verify.notWaiting')}</p>
          <Button as={Link} to={`/staff/matches/${match.id}`} variant="secondary" size="sm" className="rounded-pill">
            {t('staff.verify.openMatch')}
            <ArrowRight size={14} aria-hidden="true" />
          </Button>
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* The evidence first: ownership is decided on what the reporters
              said, not on how alike the photographs look. */}
          <CaseThread match={match} replies={replies} lost={lost} found={found} title={t('staff.verify.evidenceTitle')} />
          <section aria-labelledby="case-heading" className="flex flex-col gap-3">
            <h2 id="case-heading" className="text-lg font-bold text-fg">{t('staff.verify.caseTitle')}</h2>
            <MatchPairCard match={match} lost={lost} found={found} visual={visual} hideStage hideHeader headingAs="h3" />
          </section>
        </div>

        {awaiting && (
          <DecisionPanel
            match={match}
            staff={staff}
            lost={lost}
            found={found}
            owner={owner}
            finder={finder}
            onDecided={(outcome) => {
              setDecided(outcome)
              reload()
            }}
            onUpdated={reload}
          />
        )}
      </div>
    </div>
  )
}

function DecisionPanel({ match, staff, lost, found, owner, finder, onDecided, onUpdated }) {
  const [note, setNote] = useState(match.staffNotes ?? '')
  const [busyAction, setBusyAction] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [asking, setAsking] = useState(null) // 'confirm' | 'reject' | null

  const run = async (name, action, after) => {
    setBusyAction(name)
    setActionError(null)
    try {
      await action()
      setAsking(null)
      after()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught : new Error(String(caught)))
      setAsking(null)
    } finally {
      setBusyAction(null)
    }
  }

  const decide = (kind) =>
    run(
      kind,
      () =>
        kind === 'confirm'
          ? matchService.confirmMatch(match.id, { actorId: staff.id, staffId: staff.id, note: note.trim() })
          : matchService.rejectMatch(match.id, { staffId: staff.id, note: note.trim() }),
      () => onDecided(kind),
    )

  return (
    <section
      aria-labelledby={`decision-${match.id}`}
      className="flex flex-col gap-5 rounded-[1.75rem] bg-seafoam p-5 shadow-card sm:p-6 xl:sticky xl:top-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand/15 pb-3">
        <h2 id={`decision-${match.id}`} className="text-xl font-extrabold tracking-tight text-fg">
          {t('staff.verify.decision')}
        </h2>
        <MatchStatusBadge status={match.status} className="px-2.5 py-0.5 text-xs" />
      </div>

      <p className="rounded-control bg-panel/80 px-3 py-2 text-sm text-fg">
        {t('staff.verify.suggestion')}
      </p>

      <Completeness lost={lost} found={found} match={match} />

      {/* Contact details: staff only. */}
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-fg">{t('staff.verify.details')}</h3>
        {/* Staff only, said plainly: a lock, not an alarm. */}
        <p className="flex items-start gap-2 rounded-control bg-brand-deep px-3 py-2 text-sm font-semibold text-fg-inverted">
          <Lock size={15} className="mt-0.5 shrink-0 text-seafoam" aria-hidden="true" />
          {t('staff.verify.staffOnly')}
        </p>
        <ul className="grid gap-3 sm:grid-cols-2">
          <ContactCard role={t('staff.verify.owner')} person={owner} />
          <ContactCard role={t('staff.verify.finder')} person={finder} />
        </ul>
      </div>

      <Textarea
        label={t('staff.verify.note')}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        rows={3}
        maxLength={255}
        placeholder={t('staff.verify.notePlaceholder')}
        hint={t('staff.verify.noteHint')}
      />

      {actionError && (
        <p role="alert" className="text-sm text-danger">
          {t('ui.notSaved', { message: errorText(actionError) })}
        </p>
      )}

      {/* One column, full width, at every size. Side by side, three long
          labels were squeezed into this 24rem panel until they wrapped into
          each other and "Not the same pet" showed as "the same". Confirm and
          ask sit together; ruling out sits below a divider, so it is never a
          slip away from Confirm. */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <Button onClick={() => setAsking('confirm')} disabled={Boolean(busyAction)} fullWidth>
            <Check size={16} aria-hidden="true" />
            {t('staff.verify.confirm')}
          </Button>
          <Button
            variant="secondary"
            fullWidth
            isLoading={busyAction === 'info'}
            disabled={Boolean(busyAction) || !note.trim()}
            onClick={() =>
              run(
                'info',
                () => matchService.requestMoreInformation(match.id, { staffId: staff.id, note: note.trim() }),
                onUpdated,
              )
            }
          >
            {t('staff.verify.requestInfo')}
          </Button>
        </div>
        <div className="border-t border-border pt-3">
          {/* Needs the note before the dialog, like "Request more information":
              the server refuses a rejection without one, and finding that out
              after confirming was a dead end. */}
          <Button
            variant="danger"
            onClick={() => setAsking('reject')}
            disabled={Boolean(busyAction) || !note.trim()}
            fullWidth
          >
            <X size={16} aria-hidden="true" />
            {t('myMatches.notSame')}
          </Button>
        </div>
      </div>
      {/* Primary, secondary, destructive — the variants already said which is
          which, but only to somebody who knows the design system. These lines
          say what actually happens, because the difference between the three is
          consequence, not colour, and Confirm closes two cases for good. */}
      <dl className="-mt-1 grid gap-x-6 gap-y-1.5 text-sm text-fg-muted sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold text-fg">{t('staff.verify.confirm')}</dt>
        <dd>{t('staff.verify.confirmMeans')}</dd>
        <dt className="font-semibold text-fg">{t('staff.verify.requestInfo')}</dt>
        <dd>{t('staff.verify.requestMeans')}</dd>
        <dt className="font-semibold text-fg">{t('myMatches.notSame')}</dt>
        <dd>{t('staff.verify.rejectMeans')}</dd>
      </dl>

      {!note.trim() && (
        <p className="-mt-2 text-sm text-fg-muted">
          {t('staff.verify.noteNeeded')}
        </p>
      )}

      <Modal
        isOpen={Boolean(asking)}
        onClose={() => !busyAction && setAsking(null)}
        size="sm"
        title={asking ? t(`staff.verify.decisions.${asking}.title`) : ''}
        description={asking ? t(`staff.verify.decisions.${asking}.description`) : ''}
        footer={
          asking && (
            <>
              <Button variant="ghost" onClick={() => setAsking(null)} disabled={Boolean(busyAction)} data-autofocus>
                {t('publication.goBack')}
              </Button>
              <Button
                variant={DECISION_VARIANTS[asking]}
                isLoading={busyAction === asking}
                onClick={() => decide(asking)}
              >
                {t(`staff.verify.decisions.${asking}.button`)}
              </Button>
            </>
          )
        }
      />
    </section>
  )
}

function ContactCard({ role, person }) {
  return (
    <li className="flex flex-col gap-1 rounded-control bg-panel p-3 text-sm">
      <p className="text-xs font-semibold text-fg-muted">{role}</p>
      <p className="font-semibold text-fg">{person?.fullName ?? t('detail.unknown')}</p>
      <p className="flex min-w-0 items-center gap-1.5 text-fg-muted">
        <Mail size={14} className="shrink-0 text-fg-subtle" aria-hidden="true" />
        <span className="break-all">{person?.email || '—'}</span>
      </p>
      <p className="flex items-center gap-1.5 text-fg-muted">
        <Phone size={14} className="shrink-0 text-fg-subtle" aria-hidden="true" />
        {person?.phone || '—'}
      </p>
    </li>
  )
}

/** The outcome of a decision made on this visit, once its card has left the queue. */
function DecidedStrip({ lost, found, outcome }) {
  if (outcome === 'confirm') {
    return (
      <StatusStrip tone="success" icon={HeartHandshake} title={t('myMatches.confirmedTitle')}>
        <PairingName lost={lost} found={found} />: {t('staff.verify.confirmedStrip')}
      </StatusStrip>
    )
  }

  return (
    <div role="status" className="flex items-start gap-3 rounded-card border border-border bg-surface px-4 py-3">
      <CircleX size={20} className="mt-0.5 shrink-0 text-fg-muted" aria-hidden="true" />
      <div className="flex flex-col gap-0.5">
        <p className="font-semibold text-fg">{t('staff.verify.ruledOut')}</p>
        <p className="text-sm text-fg">
          <PairingName lost={lost} found={found} />: {t('staff.verify.ruledOutStrip')}
        </p>
      </div>
    </div>
  )
}

/**
 * What the system can actually tell a coordinator about this pairing before
 * they decide.
 *
 * Every line is computed from the two reports in front of it. The reference
 * design puts a verification checklist in this position with items like
 * "auto-screening completed" and "contact verified" — we have neither of
 * those, and a tick beside a check nobody ran would be worse than no panel at
 * all. So the composition is kept and filled with what is true:
 *
 *   * whether each side has a photograph — the one thing an owner recognises;
 *   * whether each side has a map pin, or only a city;
 *   * whether anyone has given contact details, which decides whether a
 *     handover can be arranged at all;
 *   * how many characteristics the matching algorithm found aligned, which
 *     is already stored per signal in `match_signals`.
 *
 * "Needs a look" is amber and never red: none of these is a failure. A found
 * report with no photograph is still a real sighting, and the panel's job is
 * to say where the thin evidence is, not to grade it.
 */
function Completeness({ lost, found, match }) {
  const aligned = match.signals.filter((signal) => signal.matched).length
  const bothPinned = hasCoordinates(lost.location) && hasCoordinates(found.location)
  const photoCount = [lost, found].filter((report) => report.photos.length > 0).length
  const contactable = [lost, found].filter(
    (report) =>
      report.contactPreferences.showEmail ||
      report.contactPreferences.allowPlatformContact,
  ).length

  const checks = [
    {
      ok: photoCount === 2,
      label: t('staff.verify.checks.photos'),
      detail:
        photoCount === 2
          ? t('staff.verify.checks.photosBoth')
          : photoCount === 1
            ? t('staff.verify.checks.photosOne')
            : t('staff.verify.checks.photosNone'),
    },
    {
      ok: bothPinned,
      label: t('staff.verify.checks.mapped'),
      detail: bothPinned
        ? t('staff.verify.checks.mappedBoth', { a: lost.location.city, b: found.location.city })
        : t('staff.verify.checks.mappedNot'),
    },
    {
      ok: contactable === 2,
      label: t('staff.verify.checks.reachable'),
      detail:
        contactable === 2
          ? t('staff.verify.checks.reachableBoth')
          : t('staff.verify.checks.reachableNot'),
    },
    {
      ok: aligned >= 5,
      label: t('matching.align', { aligned, total: match.signals.length }),
      detail:
        aligned >= 5
          ? t('staff.verify.checks.alignBroad')
          : t('staff.verify.checks.alignFew'),
    },
  ]

  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-sm font-semibold text-fg">{t('staff.verify.checks.title')}</h3>

      <ul className="flex flex-col gap-2.5">
        {checks.map((check) => (
          <li key={check.label} className="flex items-start gap-2.5">
            {check.ok ? (
              <CircleCheck
                size={17}
                className="mt-0.5 shrink-0 text-success"
                aria-hidden="true"
              />
            ) : (
              <CircleAlert size={17} className="mt-0.5 shrink-0 text-lost" aria-hidden="true" />
            )}
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-semibold text-fg">
                {check.label}
                {/* The word, not only the icon and its colour. */}
                <span className="sr-only">{check.ok ? t('staff.verify.checks.fine') : t('staff.verify.checks.needsLook')}</span>
              </span>
              <span className="text-sm text-fg-muted">{check.detail}</span>
            </span>
          </li>
        ))}
      </ul>

      <p className="text-sm text-fg-muted">
        {t('staff.verify.checks.note')}
      </p>
    </div>
  )
}
