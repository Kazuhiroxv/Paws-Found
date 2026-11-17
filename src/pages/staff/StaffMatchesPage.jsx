import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Heart } from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { LoadingSkeleton } from '@/components/ui'
import { PairingName } from '@/components/MatchComparison'
import { MATCH_STATUSES, wasWithdrawn } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { formatRelativeTime } from '@/utils/date'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'
import { QueueAction, StaffEmpty, StaffHeader } from './StaffHeader'
import { MOVE_DOTS, loadMatchPairs, stageLabel, whoseMove } from './staffReplies'

// Each label is `staff.matches.tabs.<id>`, read when the tabs render.
const TABS = [
  { id: 'open', statuses: [MATCH_STATUSES.SUGGESTED] },
  { id: 'review', statuses: [MATCH_STATUSES.VERIFICATION_REQUESTED, MATCH_STATUSES.UNDER_REVIEW] },
  { id: 'confirmed', statuses: [MATCH_STATUSES.CONFIRMED] },
  { id: 'closed', statuses: [MATCH_STATUSES.REJECTED, MATCH_STATUSES.DISMISSED] },
]

const loadQueue = () => loadMatchPairs()

/**
 * The Match Queue (Operations Desk, 2026-11-16): every stored pairing, for
 * scanning. One row each — both photographs, the score, the stage once, and
 * whose move it is — opening the match workbench (StaffMatchPage), where the
 * comparison, its reasons and the actions are. Highest score first, as the
 * API orders them.
 *
 * Visual similarity is not shown here: it is computed per report on request,
 * and asking for it for every row would be one AI request per pairing. The
 * workbench asks for the one pairing it shows.
 */
export function StaffMatchesPage() {
  const [chosenTab, setChosenTab] = useState(null)
  const { data, error, isLoading } = useAsync(loadQueue)
  const { hash } = useLocation()
  const navigate = useNavigate()

  // Links from before the workbench (Notifications, bookmarks) arrive as
  // #match-3: that pairing now has its own page.
  useEffect(() => {
    const id = hash.match(/^#match-(\d+)$/)?.[1]
    if (id) navigate(`/staff/matches/${id}`, { replace: true })
  }, [hash, navigate])

  const pairs = data?.pairs ?? []
  const countFor = (statuses) => pairs.filter((item) => statuses.includes(item.match.status)).length
  const header = (
    <StaffHeader
      title={t('staff.matches.title')}
      workload={
        data &&
        t('staff.matches.workload', {
          coordinator: countFor(TABS[1].statuses),
          reporters: countFor(TABS[0].statuses),
        })
      }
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
          {t('staff.matches.failed', { message: errorText(error) })}
        </p>
      </div>
    )
  }

  const tab = chosenTab ?? 'review'
  const activeTab = TABS.find((item) => item.id === tab)
  const visible = pairs.filter((item) => activeTab.statuses.includes(item.match.status))

  return (
    <div className="flex flex-col gap-5">
      {header}

      <div className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0" role="tablist" aria-label={t('staff.matches.stage')}>
        {TABS.map((item) => {
          const isSelected = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={isSelected}
              aria-controls="match-panel"
              onClick={() => setChosenTab(item.id)}
              className={cn(
                'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-pill px-3.5 text-sm whitespace-nowrap transition-colors',
                isSelected ? 'bg-brand-deep font-bold text-fg-inverted' : 'bg-panel/70 text-fg ring-1 ring-border hover:bg-panel',
              )}
            >
              {t(`staff.matches.tabs.${item.id}`)}
              <span className={cn('text-xs font-bold tabular-nums', isSelected ? 'text-seafoam' : 'text-fg-muted')}>{countFor(item.statuses)}</span>
            </button>
          )
        })}
      </div>

      <div id="match-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {visible.length === 0 ? (
          <StaffEmpty icon={Heart} title={t(`staff.matches.empty.${tab}`)} body={t(`staff.matches.empty.${tab}Body`)} />
        ) : (
          <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-[1.5rem] bg-panel shadow-card ring-1 ring-black/5">
            {visible.map(({ match, lostReport, foundReport }) => (
              <MatchRow
                key={match.id}
                match={match}
                lost={lostReport}
                found={foundReport}
                move={whoseMove(match, data.replies[match.id] ?? [])}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function MatchRow({ match, lost, found, move }) {
  const withdrawn = wasWithdrawn(match.status, lost, found)

  return (
    <li id={`match-${match.id}`} className="relative flex flex-col gap-3 p-3 transition-colors hover:bg-surface has-[a:focus-visible]:bg-surface sm:flex-row sm:items-center sm:gap-5 sm:p-4">
      <span aria-hidden="true" className="grid h-24 w-full shrink-0 grid-cols-2 gap-0.5 overflow-hidden rounded-[1rem] bg-surface-muted sm:h-20 sm:w-40">
        {[lost, found].map((report) => {
          const photo = report.photos.find((item) => item.isPrimary) ?? report.photos[0]
          return <img key={report.id} src={photo?.url ?? photoPlaceholder} alt="" loading="lazy" className="size-full object-cover object-[50%_35%]" />
        })}
      </span>

      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-extrabold tracking-tight text-fg">
          <Link to={`/staff/matches/${match.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            <PairingName lost={lost} found={found} />
          </Link>
        </h2>
        <p className="text-sm text-fg-muted">
          {t('staff.matches.places', { lost: lost.location.city, found: found.location.city })} · {formatRelativeTime(match.updatedAt)}
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 sm:w-[25rem] sm:flex-nowrap">
        <p className="w-28 shrink-0">
          <span className="block text-lg font-extrabold text-fg tabular-nums">{t('visual.outOf', { score: match.score })}</span>
          <span className="block text-xs text-fg-muted">{t('matching.compatibility')}</span>
        </p>
        <p className="flex min-w-0 flex-1 items-start gap-2 text-sm">
          <span aria-hidden="true" className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', MOVE_DOTS[withdrawn ? 'closed' : move])} />
          <span>
            <span className="block font-semibold text-fg">{stageLabel(match, lost, found)}</span>
            <span className="block text-fg-muted">{t(`staff.matches.move.${withdrawn ? 'closed' : move}`)}</span>
          </span>
        </p>
        <QueueAction hideOnPhone>{t('staff.matches.open')}</QueueAction>
      </div>
    </li>
  )
}
