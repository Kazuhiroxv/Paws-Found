import { CalendarDays, MapPin } from 'lucide-react'
import { PET_SEX_LABELS, PET_SIZE_LABELS, REPORT_TYPES, colourLabel, speciesLabel } from '@/constants'
import { formatDate, formatTime12Hour } from '@/utils/date'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'

/**
 * The report as it is coming together (Guided Journey, 2026-11-16): the same
 * order and voice as the Report Detail page it will become, so filling the
 * form and reading the report feel like one product. Beside the steps on a
 * laptop, in a sheet on a phone, and at full size on the Review step.
 *
 * Built only from what has been entered; anything not yet given is simply
 * left out, never invented. The photograph is the one the reporter chose.
 *
 * @param {Object} props
 * @param {Object} props.values  The wizard's values.
 * @param {boolean} [props.large]  The Review step's full-size version.
 * @param {(stepId: string) => void} [props.onEdit]  Shows an Edit link per section.
 */
export function ReportPreview({ values, large = false, onEdit }) {
  const isFound = values.reportType === REPORT_TYPES.FOUND
  const photo = values.photos.find((item) => item.isPrimary) ?? values.photos[0]
  const name = (!isFound && values.petName.trim()) || (values.species ? t('common.nameUnknown', { species: speciesLabel(values.species) }) : t('reportForm.journey.yourPet'))
  // The breed when given (it names the kind), otherwise the kind of animal.
  const kind = values.breed || (values.species && speciesLabel(values.species))
  const colours = [values.primaryColor, values.secondaryColor].filter(Boolean).map(colourLabel).join(' & ')
  const facts = [
    [t('reportForm.details.species'), kind],
    [t('reportForm.details.sex'), values.sex && PET_SEX_LABELS[values.sex]],
    [t('reportForm.details.size'), values.size && PET_SIZE_LABELS[values.size]],
    [t('reportForm.journey.colourTitle'), colours],
  ]
  const place = [values.city, values.province].filter(Boolean).join(', ')
  const when = [
    values.incidentDate && formatDate(values.incidentDate),
    values.incidentTime && t('detail.aroundTime', { time: formatTime12Hour(values.incidentTime) }),
  ].filter(Boolean).join(' · ')

  const edit = (stepId, section) =>
    onEdit && (
      <button type="button" onClick={() => onEdit(stepId)} className="text-sm font-semibold text-brand-hover hover:underline">
        {t('common.edit')}
        <span className="sr-only"> {section}</span>
      </button>
    )

  return (
    <article className={cn('flex flex-col gap-5', large && 'lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-start lg:gap-10')}>
      <div className="relative">
        <div className={cn('relative overflow-hidden rounded-[1.4rem] bg-surface-muted', large ? 'aspect-4/3' : 'aspect-[16/10]')}>
          {photo?.url ? (
            <>
              <img src={photo.url} alt="" aria-hidden="true" className="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-2xl" />
              <img src={photo.url} alt={photo.alt || t('reportForm.review.photoAlt')} className="relative size-full object-contain" />
            </>
          ) : (
            <p className="flex size-full items-center justify-center px-6 text-center text-sm text-fg-muted">{t('reportForm.journey.previewNoPhoto')}</p>
          )}
          <span
            className={cn(
              'absolute top-4 right-4 rotate-[-6deg] rounded-control px-3.5 py-1 text-lg font-extrabold tracking-wide uppercase shadow-raised',
              isFound ? 'bg-brand text-fg-inverted' : 'bg-accent text-fg',
            )}
          >
            {isFound ? t('labels.reportType.found') : t('labels.reportType.lost')}
          </span>
        </div>
        {/* The name on a tab of the card's own colour, over the photo's corner. */}
        <h3
          className={cn(
            'absolute -bottom-px left-0 max-w-[85%] truncate rounded-tr-[1.2rem] bg-panel pt-2 pr-5 font-bold tracking-tight text-fg',
            large ? 'text-[2.25rem] leading-tight' : 'text-[1.75rem] leading-tight',
          )}
        >
          {name}
        </h3>
        {large && <div className="absolute top-4 left-4 rounded-pill bg-panel/95 px-3 py-1 shadow-card">{edit('photos', t('reportForm.steps.photos'))}</div>}
      </div>

      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3">
          <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            {facts.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs font-semibold text-fg-muted">{label}</dt>
                <dd className={cn('text-sm', value ? 'text-fg' : 'text-fg-subtle')}>{value || '—'}</dd>
              </div>
            ))}
          </dl>
          {edit('pet', t('reportForm.steps.pet'))}
        </div>

        <section className="border-t border-border pt-4">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-bold tracking-[0.06em] text-brand-hover uppercase">{t('detail.lookFor')}</h4>
            {edit('lookFor', t('reportForm.steps.lookFor'))}
          </div>
          <p className={cn('mt-1', values.distinctiveMarkings ? 'text-fg' : 'text-fg-subtle')}>{values.distinctiveMarkings || '—'}</p>
        </section>

        <section className="grid gap-4 border-t border-border pt-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="flex gap-2.5">
            <MapPin size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-fg-muted">{isFound ? t('detail.foundNear') : t('detail.seenNear')}</h4>
              <p className="text-fg">{place || '—'}</p>
              {values.locationLabel && <p className="text-sm text-fg-muted">{values.locationLabel}</p>}
            </div>
          </div>
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex gap-2.5">
              <CalendarDays size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
              <div>
                <h4 className="text-sm font-semibold text-fg-muted">{isFound ? t('detail.foundOn') : t('detail.lastSeen')}</h4>
                <p className="text-fg">{when || '—'}</p>
              </div>
            </div>
            {edit('place', t('reportForm.steps.place'))}
          </div>
        </section>

        <section className="border-t border-border pt-4">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-semibold text-fg-muted">{isFound ? t('detail.finderSaid') : t('detail.whatHappened')}</h4>
            {edit('story', t('reportForm.steps.story'))}
          </div>
          <p className={cn('mt-1', large ? '' : 'line-clamp-3', values.description ? 'text-fg' : 'text-fg-subtle')}>
            {values.description || '—'}
          </p>
        </section>
      </div>
    </article>
  )
}
