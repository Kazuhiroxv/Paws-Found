import { useCallback, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Printer } from 'lucide-react'
import { encode } from 'uqr'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { Button, Container, EmptyState, LoadingSkeleton } from '@/components/ui'
import { PET_SEX_LABELS, PET_SIZE_LABELS, REPORT_TYPES, colourLabel, speciesLabel } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { petService } from '@/services'
import { formatDate } from '@/utils/date'
import { t } from '@/i18n'

/**
 * A printable lost or found poster for one published report (V2, 1 Dec 2026):
 * the barangay-board, vet-clinic-door version of the report page.
 *
 * Only what the public report page already shows: the photo, what to look
 * for, the general area and the date. Never a phone number, an email or an
 * exact address: anyone who recognises the pet scans the QR code (or types
 * the address) and answers through Paws&Found, where a Pet Coordinator can
 * check the claim. One A4 portrait page.
 */
export function PosterPage() {
  const { id } = useParams()
  const load = useCallback(() => petService.getReportById(id), [id])
  const { data: report, error, isLoading } = useAsync(load)
  const url = `${window.location.origin}${import.meta.env.BASE_URL}pet/${id}`.replace(/([^:]\/)\/+/g, '$1')
  const qr = useMemo(() => encode(url, { ecc: 'M', border: 1 }), [url])

  if (isLoading) return <Container width="wizard"><LoadingSkeleton lines={8} /></Container>
  // Report details are for signed-in people only (api/reports.php), so the
  // poster is printed by someone signed in; a scanned QR code leads a
  // stranger to the report's own sign-in prompt.
  if (error?.payload?.code === 'auth_required') {
    return (
      <Container width="wizard">
        <title>{`${t('detail.poster.title')} · Paws&Found`}</title>
        <EmptyState
          title={t('detail.poster.signIn')}
          description={t('detail.poster.signInBody')}
          action={<Button as={Link} to="/login" state={{ from: `/pet/${id}/poster` }}>{t('shell.navbar.signIn')}</Button>}
        />
      </Container>
    )
  }
  if (error || !report || report.publicationStatus !== 'published') {
    return (
      <Container width="wizard">
        <title>{`${t('detail.poster.title')} · Paws&Found`}</title>
        <EmptyState title={t('detail.poster.unavailable')} description={t('detail.poster.unavailableBody')} />
      </Container>
    )
  }

  const isFound = report.reportType === REPORT_TYPES.FOUND
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })
  const photo = report.photos?.find((item) => item.isPrimary) ?? report.photos?.[0]
  const sex = report.sex && report.sex !== 'unknown' ? PET_SEX_LABELS[report.sex] : null
  const facts = [
    [t('detail.poster.what'), [speciesLabel(report.species), report.breed, sex].filter(Boolean).join(' · ')],
    [t('detail.poster.looks'), [[report.primaryColor, report.secondaryColor].filter(Boolean).map(colourLabel).join(' & '), report.size && PET_SIZE_LABELS[report.size]].filter(Boolean).join(' · ')],
    [isFound ? t('detail.poster.foundNear') : t('detail.poster.lastSeen'), report.location?.city],
    [t('detail.poster.when'), formatDate(report.incidentDate)],
    [t('detail.poster.marks'), report.distinctiveMarkings],
  ].filter(([, value]) => value)

  return (
    <Container width="wizard" className="flex flex-col gap-5 print:max-w-none print:p-0">
      <title>{`${t('detail.poster.title')}: ${name} · Paws&Found`}</title>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={`/pet/${id}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand-hover hover:underline">
          <ArrowLeft size={16} aria-hidden="true" />
          {t('detail.poster.back')}
        </Link>
        <Button onClick={() => window.print()}>
          <Printer size={17} aria-hidden="true" />
          {t('detail.poster.print')}
        </Button>
      </div>
      <p className="text-sm text-fg-muted print:hidden">{t('detail.poster.note')}</p>

      <article className="poster-sheet flex flex-col overflow-hidden rounded-environment bg-white text-fg shadow-raised ring-1 ring-border print:rounded-none print:shadow-none print:ring-0">
        <header className={isFound ? 'bg-brand-deep px-8 py-5 text-white' : 'bg-accent px-8 py-5 text-fg'}>
          <h1 className="font-display text-[3.6rem] leading-none font-extrabold tracking-tight sm:text-[4.5rem]">
            {isFound ? t('detail.poster.found') : t('detail.poster.lost')}
          </h1>
          <p className="mt-1 text-lg font-semibold">{isFound ? t('detail.poster.foundLead') : t('detail.poster.lostLead')}</p>
        </header>

        <img
          src={photo?.url ?? photoPlaceholder}
          alt={photo?.alt || name}
          className="aspect-[4/3] w-full object-cover"
        />

        <div className="flex flex-col gap-5 px-8 py-6">
          <p className="font-display text-[2.4rem] leading-tight font-extrabold text-brand-deep">{name}</p>
          <dl className="grid gap-x-6 gap-y-2 text-lg sm:grid-cols-[auto_1fr]">
            {facts.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="font-bold text-fg-muted">{label}</dt>
                <dd className="text-fg">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="flex items-center gap-6 rounded-card border-2 border-dashed border-brand/40 p-4">
            <svg
              role="img"
              aria-label={t('detail.poster.qrLabel')}
              viewBox={`0 0 ${qr.size} ${qr.size}`}
              shapeRendering="crispEdges"
              className="size-32 shrink-0 sm:size-36"
            >
              <rect width={qr.size} height={qr.size} fill="#fff" />
              <path
                fill="#0b4b49"
                d={qr.data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')}
              />
            </svg>
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-lg font-bold text-brand-deep">{isFound ? t('detail.poster.scanFound') : t('detail.poster.scanLost')}</p>
              <p className="text-fg">{t('detail.poster.scanBody')}</p>
              <p className="font-mono text-sm break-all text-fg-muted">{url}</p>
            </div>
          </div>
          <p className="text-sm text-fg-muted">{t('detail.poster.footer')}</p>
        </div>
      </article>
    </Container>
  )
}
