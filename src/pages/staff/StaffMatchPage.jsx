import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, RotateCcw } from 'lucide-react'
import { Button, LoadingSkeleton, Textarea } from '@/components/ui'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { MatchPairCard } from '@/components/MatchComparison'
import { MATCH_STATUSES, MATCH_STATUSES_AWAITING_STAFF, wasWithdrawn } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { useAiMode } from '@/hooks/useAiMode'
import { matchService } from '@/services'
import { formatRelativeTime } from '@/utils/date'
import { cn } from '@/utils/cn'
import { useRevealWhen } from '@/utils/reveal'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'
import { StaffHeader } from './StaffHeader'
import { CaseThread } from './StaffCaseThread'
import { MOVE_DOTS, loadMatchCase, pairTitle, stageLabel, whoseMove } from './staffReplies'

/**
 * The match workbench (Operations Desk, 2026-11-16).
 *
 * The stage said once, with whose move it is and the one action the
 * coordinator has here; the two reports side by side with the match score
 * (the rules' comparison of the report details) and, separately, the visual
 * similarity (a comparison of the photographs) — neither proves identity; why
 * they were paired; and the case thread. Deciding a pairing happens in
 * Ownership verification, beside the contact details and the case note; this
 * page only reopens a decision made in error.
 */
export function StaffMatchPage() {
  const { id } = useParams()
  const aiMode = useAiMode()
  const load = useCallback(() => loadMatchCase(id, { withVisual: aiMode !== 'off' }), [id, aiMode])
  const { data, error, isLoading, reload } = useAsync(load)
  const [reopened, setReopened] = useState(0)
  const reopenedRef = useRevealWhen(reopened)
  const back = { to: '/staff/matches', label: t('staff.matches.title') }

  if (isLoading && !data) {
    return (
      <div className="flex flex-col gap-6">
        <StaffHeader title={t('staff.matches.title')} back={back} />
        <LoadingSkeleton lines={8} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <StaffHeader title={t('staff.matches.title')} back={back} />
        <p role="alert" className="text-sm text-danger">
          {t('staff.matches.failed', { message: errorText(error) })}
        </p>
      </div>
    )
  }

  const { match, lost, found, visual, replies } = data
  const withdrawn = wasWithdrawn(match.status, lost, found)
  const move = withdrawn ? 'closed' : whoseMove(match, replies)

  return (
    <div id={`match-${match.id}`} className="flex flex-col gap-6">
      <StaffHeader
        title={pairTitle(lost, found)}
        back={back}
        workload={t('staff.matches.workbenchLine', { raised: formatRelativeTime(match.createdAt), changed: formatRelativeTime(match.updatedAt) })}
      />

      {reopened > 0 && (
        <p ref={reopenedRef} tabIndex={-1} role="status" className="scroll-mt-24 rounded-[1.25rem] bg-seafoam px-5 py-3 font-semibold text-fg outline-none">
          {t('staff.matches.reopened')}. {t('staff.matches.reopenedBody')}
        </p>
      )}

      <section aria-labelledby="stage-heading" className="flex flex-col gap-4 rounded-[1.75rem] bg-seafoam p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className={cn('mt-2 size-3 shrink-0 rounded-full', MOVE_DOTS[move])} />
          <div>
            <h2 id="stage-heading" className="text-xl font-extrabold tracking-tight text-fg">{stageLabel(match, lost, found)}</h2>
            <p className="text-fg">{t(`staff.matches.move.${move}`)}</p>
            <p className="mt-1 max-w-2xl text-sm text-fg-muted">{stageBody(match, withdrawn)}</p>
          </div>
        </div>
        <StageAction match={match} withdrawn={withdrawn} onReopened={async () => { await reload(); setReopened((n) => n + 1) }} />
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <MatchPairCard match={match} lost={lost} found={found} visual={visual} hideStage hideHeader />
        <CaseThread match={match} replies={replies} lost={lost} found={found} />
      </div>
    </div>
  )
}

function stageBody(match, withdrawn) {
  if (withdrawn) return t('staff.matches.withdrawnBody')
  switch (match.status) {
    case MATCH_STATUSES.SUGGESTED:
      return t('staff.matches.waitingBody')
    case MATCH_STATUSES.CONFIRMED:
      return t('staff.matches.confirmedBody')
    case MATCH_STATUSES.REJECTED:
      return t('staff.matches.rejectedBody')
    case MATCH_STATUSES.DISMISSED:
      return t('staff.matches.dismissedBody')
    default:
      return t('staff.matches.suggestion')
  }
}

/** The one action this page offers for the stage, if any. */
function StageAction({ match, withdrawn, onReopened }) {
  if (MATCH_STATUSES_AWAITING_STAFF.includes(match.status)) {
    return (
      <Button as={Link} to={`/staff/verification/${match.id}`} className="shrink-0 self-start rounded-pill sm:self-center">
        {t('staff.matches.reviewPairing')}
        <ArrowRight size={16} aria-hidden="true" />
      </Button>
    )
  }
  // A rejection, a "Not my pet" pressed by mistake, or a confirmation can be
  // reopened. A withdrawal cannot: its case has ended.
  if ([MATCH_STATUSES.CONFIRMED, MATCH_STATUSES.REJECTED, MATCH_STATUSES.DISMISSED].includes(match.status) && !withdrawn) {
    return <ReopenAction match={match} onReopened={onReopened} />
  }
  return null
}

/**
 * Undo a decision made in error: the pairing goes back to Verification and
 * both reports back to Possible Match, with both reporters told why. The
 * server refuses if a report has been closed since, or has changed so that the
 * stored comparison no longer describes it; the refusal is shown in the dialog.
 */
function ReopenAction({ match, onReopened }) {
  const [isOpen, setIsOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState(null)
  const confirmed = match.status === MATCH_STATUSES.CONFIRMED

  const close = () => {
    setIsOpen(false)
    setReason('')
    setError(null)
  }

  const reopen = async () => {
    setIsBusy(true)
    setError(null)
    try {
      await matchService.reopenMatch(match.id, reason.trim())
      close()
      await onReopened()
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error(String(caught)))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <>
      <Button variant="secondary" onClick={() => setIsOpen(true)} className="shrink-0 self-start rounded-pill sm:self-center">
        <RotateCcw size={15} aria-hidden="true" />
        {t('staff.matches.reopen')}
      </Button>
      <ConfirmDialog
        isOpen={isOpen}
        onCancel={close}
        onConfirm={reopen}
        title={t('staff.matches.reopenTitle')}
        confirmLabel={t('staff.matches.reopen')}
        tone="primary"
        isBusy={isBusy}
        confirmDisabled={reason.trim() === ''}
        error={error}
      >
        <p>
          {confirmed ? t('staff.matches.reopenConfirmed') : t('staff.matches.reopenRejected')} {t('staff.matches.reopenTold')}
        </p>
        <p className="text-fg-muted">{t('staff.matches.reopenLimit')}</p>
        <Textarea
          label={t('staff.matches.reopenWhy')}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={255}
          required
          rows={3}
        />
      </ConfirmDialog>
    </>
  )
}
