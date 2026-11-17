import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { LoadingSkeleton } from '@/components/ui'
import { PairingName } from '@/components/MatchComparison'
import { MATCH_STATUSES_AWAITING_STAFF } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { formatRelativeTime, parseDateTime } from '@/utils/date'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'
import { QueueAction, StaffEmpty, StaffHeader } from './StaffHeader'
import { MOVE_DOTS, loadMatchPairs, stageLabel, whoseMove } from './staffReplies'

const loadQueue = () => loadMatchPairs({ statuses: MATCH_STATUSES_AWAITING_STAFF })
const time = (value) => parseDateTime(value)?.getTime() ?? 0

/**
 * Ownership verification (Operations Desk, 2026-11-16): the pairings sitting
 * on a coordinator's desk. Those waiting on a decision first (a request, or an
 * answer received), then those waiting on a reporter's answer; oldest first
 * within each. Each opens its verification workbench. No evidence and no
 * contact details here: those are on the workbench only.
 */
export function StaffVerificationPage() {
  const { data, error, isLoading } = useAsync(loadQueue)
  const { hash } = useLocation()
  const navigate = useNavigate()

  // Links from before the workbench (the Overview, Match Queue, bookmarks)
  // arrive as #match-3: that pairing now has its own page.
  useEffect(() => {
    const id = hash.match(/^#match-(\d+)$/)?.[1]
    if (id) navigate(`/staff/verification/${id}`, { replace: true })
  }, [hash, navigate])

  const rows = (data?.pairs ?? []).map((pair) => {
    const answers = data.replies[pair.match.id] ?? []
    const move = whoseMove(pair.match, answers)
    const newest = answers.reduce((latest, reply) => (time(reply.createdAt) > time(latest) ? reply.createdAt : latest), pair.match.updatedAt)
    return { ...pair, move, since: move === 'answered' ? newest : pair.match.updatedAt, yours: move !== 'awaitingAnswer' }
  })
  rows.sort((a, b) => Number(b.yours) - Number(a.yours) || time(a.since) - time(b.since))
  const yours = rows.filter((row) => row.yours).length

  const header = (
    <StaffHeader
      title={t('nav.ownershipVerification')}
      workload={data && (rows.length === 0 ? null : t('staff.verify.workload', { yours, waiting: rows.length - yours }))}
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
          {t('staff.verify.failed', { message: errorText(error) })}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {header}
      {rows.length === 0 ? (
        <StaffEmpty icon={ShieldCheck} title={t('staff.verify.nothing')} body={t('staff.verify.nothingBody')} />
      ) : (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-[1.5rem] bg-panel shadow-card ring-1 ring-black/5">
          {rows.map((row) => (
            <VerificationRow key={row.match.id} {...row} />
          ))}
        </ul>
      )}
    </div>
  )
}

function VerificationRow({ match, lostReport, foundReport, move, since, yours }) {
  return (
    <li className="relative flex flex-col gap-3 p-3 transition-colors hover:bg-surface has-[a:focus-visible]:bg-surface sm:flex-row sm:items-center sm:gap-5 sm:p-4">
      <span aria-hidden="true" className="grid h-24 w-full shrink-0 grid-cols-2 gap-0.5 overflow-hidden rounded-[1rem] bg-surface-muted sm:h-20 sm:w-40">
        {[lostReport, foundReport].map((report) => {
          const photo = report.photos.find((item) => item.isPrimary) ?? report.photos[0]
          return <img key={report.id} src={photo?.url ?? photoPlaceholder} alt="" loading="lazy" className="size-full object-cover object-[50%_35%]" />
        })}
      </span>

      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-extrabold tracking-tight text-fg">
          <Link to={`/staff/verification/${match.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            <PairingName lost={lostReport} found={foundReport} />
          </Link>
        </h2>
        <p className="text-sm text-fg-muted">
          {t('staff.matches.places', { lost: lostReport.location.city, found: foundReport.location.city })}
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 sm:w-[27rem] sm:flex-nowrap">
        <p className="flex min-w-0 flex-1 items-start gap-2 text-sm">
          <span aria-hidden="true" className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', MOVE_DOTS[move])} />
          <span>
            <span className="block font-semibold text-fg">{stageLabel(match, lostReport, foundReport)}</span>
            <span className="block text-fg-muted">{t(`staff.matches.move.${move}`)}</span>
            <span className="block text-fg-muted">{t('staff.review.since', { time: formatRelativeTime(since) })}</span>
          </span>
        </p>
        <QueueAction tone={yours ? 'accent' : 'secondary'} hideOnPhone>{t('staff.overview.review')}</QueueAction>
      </div>
    </li>
  )
}
