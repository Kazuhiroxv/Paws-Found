import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, House, MapPin } from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { Button, Container, EmptyState, LoadingSkeleton } from '@/components/ui'
import { REPORT_STATUSES, REPORT_TYPES, speciesLabel } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { petService } from '@/services'
import { formatDate } from '@/utils/date'
import { t } from '@/i18n'

/**
 * "Home again" (V2, 1 Dec 2026): every published case whose status says the
 * pet was returned. The page tells nothing a case does not say: no story is
 * written for a pet, no quote is put in an owner's mouth. Each one shows its
 * photo, name, where and when it went missing or was found, and opens the
 * case. With demonstration data, so are these.
 */
export function ReunionsPage() {
  const load = useCallback(() => petService.getReportsPage({ status: REPORT_STATUSES.RETURNED, perPage: 60 }), [])
  const { data, error, isLoading } = useAsync(load)
  const reports = data?.reports ?? []

  return (
    <div className="-my-8 flex flex-col">
      <title>{`${t('home.reunions.title')} · Paws&Found`}</title>

      <section className="relative isolate overflow-hidden bg-brand-deep py-14 text-fg-inverted sm:py-20">
        <Container className="flex flex-col items-start gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex max-w-2xl flex-col gap-4">
            <h1 className="font-display text-[3rem] leading-[1] font-extrabold tracking-[-0.03em] text-balance sm:text-[4.5rem]">
              {t('home.reunions.title')}
            </h1>
            <p className="text-lg text-seafoam sm:text-xl">{t('home.reunions.lead')}</p>
          </div>
          {data && (
            <p className="flex items-baseline gap-3">
              <span className="font-display text-[5rem] leading-none font-extrabold text-accent tabular-nums sm:text-[7rem]">{data.total}</span>
              <span className="max-w-[9rem] text-lg font-semibold text-seafoam">{t('home.reunions.count', { count: data.total })}</span>
            </p>
          )}
        </Container>
        <svg aria-hidden="true" viewBox="0 0 1440 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 -z-10 h-24 w-full">
          <path d="M0 90C240 40 420 110 700 70S1180 20 1440 60" fill="none" stroke="#f4a340" strokeWidth="3" strokeDasharray="2 12" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </section>

      <section aria-label={t('home.reunions.listLabel')} className="bg-surface py-12 sm:py-16">
        <Container>
          {isLoading && <LoadingSkeleton lines={6} />}
          {error && <p role="alert" className="text-danger">{t('home.reunions.failed')}</p>}
          {!isLoading && !error && reports.length === 0 && (
            <EmptyState title={t('home.reunions.emptyTitle')} description={t('home.reunions.emptyBody')} />
          )}
          {reports.length > 0 && (
            <ul className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {reports.map((report, index) => (
                <Reunion key={report.id} report={report} tilt={index % 2 === 0 ? '-rotate-2' : 'rotate-2'} />
              ))}
            </ul>
          )}
          <div className="mt-14 flex flex-wrap items-center gap-4 rounded-environment bg-seafoam p-6 sm:p-8">
            <p className="min-w-0 flex-1 basis-64 text-lg font-semibold text-brand-deep">{t('home.reunions.next')}</p>
            <Button as={Link} to="/report/lost">{t('nav.reportLost')}</Button>
            <Button as={Link} to="/explore" variant="secondary">{t('nav.explore')}</Button>
          </div>
        </Container>
      </section>
    </div>
  )
}

/** One case, as a pinned-up photograph with the route home under it. */
function Reunion({ report, tilt }) {
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })
  const photo = report.photos?.find((item) => item.isPrimary) ?? report.photos?.[0]
  const wasFound = report.reportType === REPORT_TYPES.FOUND
  return (
    <li className="group flex flex-col gap-4">
      <Link to={`/pet/${report.id}`} className="flex flex-col gap-4 rounded-card focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-brand">
        <figure className={`${tilt} bg-white p-3 pb-12 shadow-raised ring-1 ring-black/5 transition-transform duration-300 group-hover:rotate-0 motion-reduce:transition-none`}>
          <img src={photo?.url ?? photoPlaceholder} alt={photo?.alt || ''} loading="lazy" className="aspect-square w-full object-cover" />
          <figcaption className="mt-3 font-display text-2xl font-extrabold text-brand-deep">{name}</figcaption>
        </figure>
        <div className="flex items-center gap-2 text-sm">
          <span className="inline-flex items-center gap-1 font-semibold text-fg">
            <MapPin size={15} aria-hidden="true" className="text-lost" />
            {report.location?.city || t('detail.unknown')}
          </span>
          <svg aria-hidden="true" viewBox="0 0 80 12" className="h-3 min-w-10 flex-1">
            <path d="M2 6C20 1 40 11 60 5S74 4 78 6" fill="none" stroke="#f4a340" strokeWidth="2.5" strokeDasharray="1 6" strokeLinecap="round" />
          </svg>
          <span className="inline-flex items-center gap-1 font-semibold text-brand-hover">
            <House size={15} aria-hidden="true" />
            {t('home.reunions.home')}
          </span>
        </div>
        <p className="text-fg-muted">
          {t(wasFound ? 'home.reunions.foundOn' : 'home.reunions.lostOn', { date: formatDate(report.incidentDate) })}
          <ArrowRight size={14} aria-hidden="true" className="ml-1 inline transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
        </p>
      </Link>
    </li>
  )
}
