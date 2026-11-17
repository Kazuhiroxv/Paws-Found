import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Expand, MapPin, UserRound } from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { PhotoLightbox } from '@/components/PhotoLightbox'
import { ReportTypeBadge } from '@/components/ReportTypeBadge'
import { PET_SEX_LABELS, PET_SIZE_LABELS, REPORT_TYPES, colourLabel, speciesLabel } from '@/constants'
import { formatDate, formatRelativeTime, formatTime12Hour } from '@/utils/date'
import { t } from '@/i18n'

/**
 * The report as a coordinator judges it: the same order as the public page
 * (photographs, look for, where and when, the story), compacted, and with the
 * reporter's name, which the public does not get.
 */
export function ReportEvidence({ report, name, headingId = 'review-name' }) {
  const [shown, setShown] = useState(null)
  const photos = report.photos
  const isFound = report.reportType === REPORT_TYPES.FOUND
  const main = photos.find((item) => item.isPrimary) ?? photos[0]
  const colours = [colourLabel(report.primaryColor), report.secondaryColor && colourLabel(report.secondaryColor)].filter(Boolean).join(' & ')
  const facts = [speciesLabel(report.species), report.breed, PET_SEX_LABELS[report.sex], PET_SIZE_LABELS[report.size], colours].filter(Boolean)

  return (
    <article aria-labelledby={headingId} className="overflow-hidden rounded-[1.75rem] bg-panel shadow-card ring-1 ring-black/5">
      <div className="grid gap-0 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-2 bg-surface-muted p-3">
          {main ? (
            <button
              type="button"
              onClick={() => setShown(photos.indexOf(main))}
              className="group relative overflow-hidden rounded-[1.25rem]"
            >
              <img src={main.url} alt={main.alt || name} className="aspect-4/3 w-full object-cover" />
              <span className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full bg-panel/90 text-fg shadow-card">
                <Expand size={16} aria-hidden="true" />
                <span className="sr-only">{t('detail.photoCount', { number: photos.indexOf(main) + 1, total: photos.length })}</span>
              </span>
            </button>
          ) : (
            <img src={photoPlaceholder} alt={t('ui.noPhoto')} className="aspect-4/3 w-full rounded-[1.25rem] object-cover" />
          )}
          {photos.length > 1 && (
            <ul className="flex gap-2 overflow-x-auto">
              {photos.map((photo, index) => (
                <li key={photo.id ?? photo.url} className="shrink-0">
                  <button type="button" onClick={() => setShown(index)} className="block overflow-hidden rounded-[0.75rem]">
                    <img src={photo.url} alt={t('detail.photoCount', { number: index + 1, total: photos.length })} loading="lazy" className="size-16 object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-col gap-4 p-5 sm:p-6">
          <div>
            <ReportTypeBadge reportType={report.reportType} size="sm" />
            {/* The name is the page's h1; this is the report itself. */}
            <h2 id={headingId} className="sr-only">{t('staff.review.details')}</h2>
            <p className="mt-2 text-lg font-semibold text-fg">{facts.join(' · ')}</p>
          </div>

          <div className="rounded-[1.1rem] bg-warm-band px-4 py-3 ring-1 ring-accent/25">
            <h3 className="text-sm font-bold text-lost">{t('detail.lookFor')}</h3>
            <p className="mt-0.5 font-semibold text-fg">{report.distinctiveMarkings || t('staff.review.noneGiven')}</p>
          </div>

          <div>
            <h3 className="text-sm font-bold text-fg-muted">{t(isFound ? 'detail.foundNear' : 'detail.seenNear')}</h3>
            <p className="mt-0.5 flex items-start gap-1.5 font-semibold text-fg">
              <MapPin size={16} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
              <span>
                {report.location.label || report.location.city}
                <span className="block text-sm font-normal text-fg-muted">
                  {[report.location.city, report.location.province].filter(Boolean).join(', ')}
                </span>
              </span>
            </p>
            <p className="mt-1.5 flex items-center gap-1.5 text-fg">
              <CalendarDays size={16} className="shrink-0 text-brand" aria-hidden="true" />
              {formatDate(report.incidentDate)}
              {report.incidentTime && ` · ${t('detail.aroundTime', { time: formatTime12Hour(report.incidentTime) })}`}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 border-t border-border p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_14rem]">
        <div>
          <h3 className="font-bold text-fg">{t('detail.whatHappened')}</h3>
          <p className="mt-1 whitespace-pre-line text-fg">{report.description || t('staff.review.noneGiven')}</p>
        </div>
        <div className="text-sm">
          <h3 className="font-bold text-fg">{t('detail.reportedBy')}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-fg">
            <UserRound size={15} className="shrink-0 text-brand" aria-hidden="true" />
            {report.reporter?.full_name ?? t('detail.unknown')}
          </p>
          <p className="mt-1 text-fg-muted">{t('detail.reportedWhen', { when: formatRelativeTime(report.createdAt ?? report.updatedAt) })}</p>
          <Link to={`/pet/${report.id}`} className="mt-2 inline-block font-semibold text-brand-hover underline">
            {t('staff.review.fullPage')}
          </Link>
        </div>
      </div>

      <PhotoLightbox
        isOpen={shown !== null}
        onClose={() => setShown(null)}
        src={shown !== null ? photos[shown]?.url : ''}
        alt={shown !== null ? photos[shown]?.alt || name : ''}
        index={shown ?? 0}
        total={photos.length}
        onStep={(step) => setShown((current) => (current + step + photos.length) % photos.length)}
      />
    </article>
  )
}
