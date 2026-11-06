import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, ClipboardCheck, ImagePlus, Link2, MapPin, PencilLine } from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { Button, EmptyState, LoadingSkeleton } from '@/components/ui'
import { PageHeader } from '@/components/PageHeader'
import { ReportTypeBadge } from '@/components/ReportTypeBadge'
import { PET_SIZE_LABELS, REPORT_TYPES, colourLabel, speciesLabel } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { petService } from '@/services'
import { formatDate, formatRelativeTime, formatTime12Hour } from '@/utils/date'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'

// New reports waiting to be published, and changes to published reports
// waiting for approval (V2 Phase 1): both are a Pet Coordinator's review.
const loadQueue = async () => {
  const [reports, revisions] = await Promise.all([petService.getReportsForReview(), petService.getRevisionQueue()])
  return { reports, revisions }
}

/**
 * Report review (Correction 4): every report waiting for a Pet Coordinator
 * before it may be published, oldest first — whoever has waited longest is
 * next. "pet coordinator muna sa reports bago mapost."
 *
 * Each opens the full report — photographs, description, distinctive
 * features, place and time, who filed it — with Approve and Not approved
 * beside it (PublicationPanel). A decision is made on the whole report, not
 * on this summary.
 */
export function StaffReviewPage() {
  const { data, error, isLoading } = useAsync(loadQueue)

  const header = (
    <PageHeader
      icon={ClipboardCheck}
      eyebrow={t('staff.eyebrow')}
      title={t('staff.review.title')}
      description={t('staff.review.description')}
      breadcrumb={[{ label: t('shell.workspace.staff'), to: '/staff' }, { label: t('staff.review.title') }]}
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

  const { reports, revisions } = data

  return (
    <div className="flex flex-col gap-6">
      {header}

      <p className="text-sm text-fg-muted" aria-live="polite">
        {reports.length === 0 ? t('staff.review.nothing') : t('staff.review.waiting', { count: reports.length })}
      </p>

      {reports.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title={t('staff.review.caughtUp')}
          description={t('staff.review.caughtUpBody')}
        />
      ) : (
        <ul className="flex flex-col gap-4" data-review-queue>
          {reports.map((report) => (
            <ReviewItem key={report.id} report={report} />
          ))}
        </ul>
      )}

      <section aria-labelledby="revision-queue-title" className="flex flex-col gap-3">
        <h2 id="revision-queue-title" className="text-lg font-semibold text-fg">
          {t('staff.review.revisionsTitle')}
        </h2>
        <p className="text-sm text-fg-muted">
          {revisions.length === 0
            ? t('staff.review.revisionsNone')
            : t('staff.review.revisionsWaiting', { count: revisions.length })}
        </p>
        {revisions.length > 0 && (
          <ul className="flex flex-col gap-3" data-revision-queue>
            {revisions.map((revision) => (
              <RevisionItem key={revision.revisionId} revision={revision} />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

/** One published report's pending changes: what changed, and why it may have to wait. */
function RevisionItem({ revision }) {
  const name = revision.petName ?? t('common.nameUnknown', { species: speciesLabel(revision.species) })
  return (
    <li>
      <article className="flex flex-col gap-3 rounded-card border border-border bg-panel p-4 shadow-card sm:flex-row sm:items-center sm:gap-5">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <ReportTypeBadge reportType={revision.reportType} size="sm" />
            <span className="text-xs text-fg-muted">
              {t('staff.review.since', { time: formatRelativeTime(revision.updatedAt) })}
            </span>
          </div>
          <h3 className="text-base font-semibold text-fg">{name}</h3>
          <p className="flex items-center gap-1.5 text-sm text-fg-muted">
            <PencilLine size={14} className="shrink-0 text-fg-subtle" aria-hidden="true" />
            {revision.changedFields.length > 0
              ? revision.changedFields.map((field) => t(`revision.fields.${field}`)).join(', ')
              : t('staff.review.photosOnly')}
          </p>
          {revision.newPhotos > 0 && (
            <p className="flex items-center gap-1.5 text-sm text-fg-muted">
              <ImagePlus size={14} className="shrink-0 text-fg-subtle" aria-hidden="true" />
              {t('revision.newPhotos', { count: revision.newPhotos })}
            </p>
          )}
          {revision.openPairings > 0 && (
            <p className="flex items-center gap-1.5 text-sm text-fg">
              <Link2 size={14} className="shrink-0 text-fg-subtle" aria-hidden="true" />
              {t('staff.review.pairingOpen')}
            </p>
          )}
        </div>
        <Button as={Link} to={`/pet/${revision.reportId}`} size="sm" className="sm:shrink-0">
          {t('staff.review.reviewChanges')}
          <ArrowRight size={14} aria-hidden="true" />
        </Button>
      </article>
    </li>
  )
}

function ReviewItem({ report }) {
  const isFound = report.reportType === REPORT_TYPES.FOUND
  const photo = report.photos[0]
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })
  const looks = [speciesLabel(report.species), report.breed, PET_SIZE_LABELS[report.size], colourLabel(report.primaryColor)]
    .filter(Boolean)
    .join(' · ')

  return (
    <li>
      <article className="flex flex-col gap-4 rounded-card border border-border bg-panel p-4 shadow-card sm:flex-row sm:items-center sm:gap-5">
        <img
          src={photo?.url ?? photoPlaceholder}
          alt={photo ? photo.alt || '' : t('ui.noPhoto')}
          loading="lazy"
          className="aspect-16/9 w-full shrink-0 rounded-control bg-surface-muted object-cover sm:aspect-square sm:size-24"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <ReportTypeBadge reportType={report.reportType} size="sm" />
            <span className="text-xs text-fg-muted">
              {t('staff.review.since', { time: formatRelativeTime(report.updatedAt) })}
            </span>
          </div>
          <h2 className="text-lg font-semibold text-fg">{name}</h2>
          <p className="text-sm text-fg-muted">{looks}</p>
          <p className="flex items-center gap-1.5 text-sm text-fg-muted">
            <MapPin size={14} className="shrink-0 text-fg-subtle" aria-hidden="true" />
            {report.location.city}, {report.location.province}
          </p>
          <p className="flex items-center gap-1.5 text-sm text-fg-muted">
            <CalendarDays size={14} className="shrink-0 text-fg-subtle" aria-hidden="true" />
            {t(isFound ? 'matching.foundOn' : 'matching.lastSeenOn', { date: formatDate(report.incidentDate) })}
            {report.incidentTime && t('staff.review.around', { time: formatTime12Hour(report.incidentTime) })}
          </p>
        </div>
        <Button as={Link} to={`/pet/${report.id}`} size="sm" className="sm:shrink-0">
          {t('staff.overview.review')}
          <ArrowRight size={14} aria-hidden="true" />
        </Button>
      </article>
    </li>
  )
}
