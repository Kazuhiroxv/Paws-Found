import { Link } from 'react-router-dom'
import { CalendarDays, ClipboardCheck, MapPin, UserRound } from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { LoadingSkeleton } from '@/components/ui'
import { ReportTypeBadge } from '@/components/ReportTypeBadge'
import { REPORT_TYPES, speciesLabel } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { petService } from '@/services'
import { formatDate, formatRelativeTime } from '@/utils/date'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'
import { QueueAction, StaffEmpty, StaffHeader } from './StaffHeader'

// New reports waiting to be published. Changes to published reports have
// their own queue, Revision review (Operations Desk, 2026-11-16).
const loadQueue = async () => ({ reports: await petService.getReportsForReview() })

/**
 * New reports (Correction 4): every report waiting for a Pet Coordinator
 * before it may be published, oldest first — whoever has waited longest is
 * next. "pet coordinator muna sa reports bago mapost."
 *
 * A queue to scan, not to decide from: each row opens the publication
 * workbench (StaffReportReviewPage), where the whole report sits beside the
 * decision. A decision is made on the whole report, never on this summary.
 */
export function StaffReviewPage() {
  const { data, error, isLoading } = useAsync(loadQueue)
  const reports = data?.reports ?? []

  const header = (
    <StaffHeader
      title={t('staff.review.title')}
      workload={
        data &&
        (reports.length === 0
          ? null
          : `${t('staff.review.waitingDecision', { count: reports.length })} ${t('staff.review.oldest', { time: formatRelativeTime(reports[0].updatedAt) })}`)
      }
    />
  )

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <LoadingSkeleton lines={5} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <p role="alert" className="text-sm text-danger">
          {t('staff.review.failed', { message: errorText(error) })}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {header}

      {reports.length === 0 ? (
        <StaffEmpty icon={ClipboardCheck} title={t('staff.review.nothing')} body={t('staff.review.caughtUpBody')} />
      ) : (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-[1.5rem] bg-panel shadow-card ring-1 ring-black/5" data-review-queue>
          {reports.map((report) => (
            <ReviewRow key={report.id} report={report} />
          ))}
        </ul>
      )}
    </div>
  )
}

function ReviewRow({ report }) {
  const isFound = report.reportType === REPORT_TYPES.FOUND
  const photo = report.photos.find((item) => item.isPrimary) ?? report.photos[0]
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })
  const reporter = report.reporter?.full_name

  return (
    // The whole row opens the workbench; the name is its keyboard link.
    <li className="relative flex gap-4 p-3 transition-colors hover:bg-surface has-[a:focus-visible]:bg-surface sm:items-center sm:p-4">
      <img
        src={photo?.url ?? photoPlaceholder}
        alt=""
        loading="lazy"
        className="size-20 shrink-0 rounded-[1rem] bg-surface-muted object-cover object-[50%_35%] sm:h-24 sm:w-32"
      />

      <div className="flex min-w-0 flex-1 flex-col gap-2 md:flex-row md:items-center md:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <ReportTypeBadge reportType={report.reportType} size="sm" />
            <span className="text-sm text-fg-muted">{t('staff.review.since', { time: formatRelativeTime(report.updatedAt) })}</span>
          </div>
          <h2 className="mt-1 text-lg font-extrabold tracking-tight text-fg">
            <Link to={`/staff/review/${report.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
              {name}
            </Link>
          </h2>
          <p className="text-sm text-fg">{[speciesLabel(report.species), report.breed].filter(Boolean).join(' · ')}</p>
        </div>

        <ul className="grid shrink-0 gap-x-6 gap-y-1 text-sm text-fg-muted sm:grid-cols-2 md:w-[24rem]">
          <li className="flex min-w-0 items-center gap-1.5">
            <MapPin size={14} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{report.location.city}</span>
          </li>
          <li className="flex items-center gap-1.5">
            <CalendarDays size={14} className="shrink-0" aria-hidden="true" />
            {t(isFound ? 'matching.foundOn' : 'matching.lastSeenOn', { date: formatDate(report.incidentDate) })}
          </li>
          {reporter && (
            <li className="flex min-w-0 items-center gap-1.5 sm:col-span-2">
              <UserRound size={14} className="shrink-0" aria-hidden="true" />
              <span className="truncate">{t('staff.review.by', { name: reporter })}</span>
            </li>
          )}
        </ul>

        <QueueAction>{t('staff.overview.review')}</QueueAction>
      </div>
    </li>
  )
}
