import { Link } from 'react-router-dom'
import { ImagePlus, Link2, PencilLine } from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { LoadingSkeleton } from '@/components/ui'
import { ReportTypeBadge } from '@/components/ReportTypeBadge'
import { speciesLabel } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { petService } from '@/services'
import { formatRelativeTime } from '@/utils/date'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'
import { QueueAction, StaffEmpty, StaffHeader } from './StaffHeader'

// The queue, and the published reports for their photographs: one list
// request rather than one per revision.
const loadRevisions = async () => {
  const [revisions, reports] = await Promise.all([petService.getRevisionQueue(), petService.getReports()])
  return { revisions, photoOf: Object.fromEntries(reports.map((report) => [report.id, primaryPhoto(report)])) }
}

function primaryPhoto(report) {
  return (report.photos.find((item) => item.isPrimary) ?? report.photos[0])?.url ?? null
}

/**
 * Revision review (Operations Desk, 2026-11-16): changes to published reports
 * waiting for a Pet Coordinator, oldest first. Each row says which details
 * changed (the queue already carries the field names) and opens the revision
 * workbench, where the published and submitted values sit side by side.
 */
export function StaffRevisionsPage() {
  const { data, error, isLoading } = useAsync(loadRevisions)
  const revisions = data?.revisions ?? []

  const header = (
    <StaffHeader
      title={t('nav.revisionReview')}
      workload={
        data &&
        (revisions.length === 0
          ? null
          : `${t('staff.revisions.waiting', { count: revisions.length })} ${t('staff.review.oldest', { time: formatRelativeTime(revisions[0].updatedAt) })}`)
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

      {revisions.length === 0 ? (
        <StaffEmpty icon={PencilLine} title={t('staff.review.revisionsNone')} body={t('staff.revisions.emptyBody')} />
      ) : (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-[1.5rem] bg-panel shadow-card ring-1 ring-black/5" data-revision-queue>
          {revisions.map((revision) => (
            <RevisionRow key={revision.revisionId} revision={revision} photo={data.photoOf[revision.reportId]} />
          ))}
        </ul>
      )}
    </div>
  )
}

function RevisionRow({ revision, photo }) {
  const name = revision.petName ?? t('common.nameUnknown', { species: speciesLabel(revision.species) })
  const fields = revision.changedFields.map((field) => t(`revision.fields.${field}`))

  return (
    <li className="relative flex gap-4 p-3 transition-colors hover:bg-surface has-[a:focus-visible]:bg-surface sm:items-center sm:p-4">
      <img src={photo ?? photoPlaceholder} alt="" loading="lazy" className="size-20 shrink-0 rounded-[1rem] bg-surface-muted object-cover object-[50%_35%] sm:h-24 sm:w-32" />

      <div className="flex min-w-0 flex-1 flex-col gap-2 md:flex-row md:items-center md:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <ReportTypeBadge reportType={revision.reportType} size="sm" />
            <span className="text-sm text-fg-muted">{t('staff.revisions.submitted', { time: formatRelativeTime(revision.updatedAt) })}</span>
          </div>
          <h2 className="mt-1 text-lg font-extrabold tracking-tight text-fg">
            <Link to={`/staff/revisions/${revision.reportId}`} className="after:absolute after:inset-0 focus-visible:outline-none">
              {name}
            </Link>
          </h2>
          <p className="text-sm text-fg">
            {fields.length > 0
              ? t('staff.revisions.changed', { count: fields.length, fields: fields.join(', ') })
              : t('staff.review.photosOnly')}
          </p>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {revision.newPhotos > 0 && (
              <span className="inline-flex items-center gap-1.5 text-fg-muted">
                <ImagePlus size={14} className="shrink-0" aria-hidden="true" />
                {t('revision.newPhotos', { count: revision.newPhotos })}
              </span>
            )}
            {revision.openPairings > 0 && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-lost">
                <Link2 size={14} className="shrink-0" aria-hidden="true" />
                {t('staff.revisions.blocked')}
              </span>
            )}
          </div>
        </div>

        <QueueAction>{t('staff.review.reviewChanges')}</QueueAction>
      </div>
    </li>
  )
}
