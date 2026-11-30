import { Link } from 'react-router-dom'
import { ArrowRight, Camera, HeartHandshake, Languages, MapPin, ShieldCheck, Smartphone, Sparkles } from 'lucide-react'
import { REPORT_STATUSES } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { useCountUp } from '@/hooks/useCountUp'
import { petService } from '@/services'
import { ShowcaseTile as Tile } from '@/components/Spotlight'
import { t } from '@/i18n'

/**
 * Home's showcase sections (bold visual pass, 28 Nov 2026, approved by Kyle):
 * a live-figures band, a moving strip of the community's report photos, and
 * a bento of what makes Paws&Found different. Every number is read from the
 * API's published reports; nothing is invented. All motion is decorative and
 * stops for anyone who asks for reduced motion (index.css "Showcase").
 */

const loadFigures = async () => {
  const [all, matching, returned] = await Promise.all([
    petService.getReportsPage({ perPage: 1 }),
    petService.getReportsPage({ perPage: 1, status: REPORT_STATUSES.POSSIBLE_MATCH }),
    petService.getReportsPage({ perPage: 1, status: REPORT_STATUSES.RETURNED }),
  ])
  return { reports: all.total, matching: matching.total, returned: returned.total }
}

const loadFaces = async () => {
  const reports = await petService.getReports({ perPage: 24 })
  return reports
    .map((report) => ({ id: report.id, photo: report.photos.find((p) => p.isPrimary) ?? report.photos[0], report }))
    .filter((item) => item.photo?.url)
}

function Figure({ value, label }) {
  const [ref, shown] = useCountUp(value)
  return (
    <div ref={ref} className="flex flex-col items-center gap-1 text-center">
      <span className="text-[2.75rem] leading-none font-extrabold tracking-tight text-fg-inverted tabular-nums sm:text-[3.5rem]">
        {value == null ? '–' : shown}
      </span>
      <span className="max-w-[12rem] text-sm font-semibold text-seafoam sm:text-base">{label}</span>
    </div>
  )
}

/** Live figures on a deep-teal band, counting up as it comes into view. */
export function ImpactBand() {
  const { data } = useAsync(loadFigures)
  return (
    <section aria-labelledby="impact-heading" className="px-3 sm:px-4 lg:px-6">
      <div className="showcase-glow relative isolate mx-auto max-w-[88rem] overflow-hidden rounded-environment bg-brand-deep px-6 py-10 shadow-raised sm:py-12">
        <h2 id="impact-heading" className="sr-only">{t('home.impact.title')}</h2>
        <div className="grid gap-8 sm:grid-cols-3 sm:gap-4">
          <Figure value={data?.reports} label={t('home.impact.reports')} />
          <Figure value={data?.matching} label={t('home.impact.matching')} />
          <Figure value={data?.returned} label={t('home.impact.returned')} />
        </div>
        <p className="mt-6 text-center text-sm text-seafoam/90">
          {t('home.impact.note')}{' '}
          <Link to="/home-again" className="inline-flex min-h-6 items-center font-bold text-accent underline underline-offset-4 hover:text-white">
            {t('home.reunions.seeAll')}
          </Link>
        </p>
      </div>
    </section>
  )
}

/**
 * The community's faces: published report photos moving slowly across the
 * page, each a link to its report. Pauses on hover and keyboard focus; with
 * reduced motion it is a row you scroll yourself.
 */
export function PhotoMarquee() {
  const { data: faces } = useAsync(loadFaces)
  if (!faces || faces.length < 4) return null
  const row = [...faces, ...faces]
  return (
    <section aria-labelledby="faces-heading" className="flex flex-col gap-5 py-12 sm:py-16">
      <div className="mx-auto flex w-full max-w-[88rem] flex-wrap items-end justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div>
          <h2 id="faces-heading" className="text-[1.75rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.1rem]">
            {t('home.faces.title')}
          </h2>
          <p className="text-fg">{t('home.faces.lead')}</p>
        </div>
        <Link to="/explore" className="group inline-flex items-center gap-1.5 font-bold text-brand-hover underline-offset-4 hover:underline">
          {t('home.faces.all')}
          <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
      <div className="marquee-mask overflow-x-auto [scrollbar-width:none] motion-safe:overflow-hidden">
        <ul className="marquee-track flex w-max gap-4 px-4">
          {row.map((item, index) => (
            <li key={`${item.id}-${index}`} aria-hidden={index >= faces.length ? 'true' : undefined}>
              <Link
                to={`/pet/${item.id}`}
                tabIndex={index >= faces.length ? -1 : undefined}
                className="group relative block h-44 w-36 overflow-hidden rounded-card shadow-card ring-1 ring-black/5 sm:h-56 sm:w-44"
              >
                <img src={item.photo.url} alt={item.photo.alt ?? ''} loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pt-8 pb-2 text-sm font-bold text-white">
                  {item.report.petName ?? item.report.location.city}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** A score ring that fills to its value when the tile comes into view. */
function ScoreRing({ value }) {
  const [ref, shown] = useCountUp(value, 1600)
  const r = 34
  const c = 2 * Math.PI * r
  return (
    <div ref={ref} className="relative size-24">
      <svg viewBox="0 0 80 80" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" strokeWidth="8" className="text-white/15" />
        <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" className="text-accent"
          strokeDasharray={c} strokeDashoffset={c * (1 - shown / 100)} />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center font-extrabold text-fg-inverted">
        <span className="text-2xl leading-none tabular-nums">{shown}</span>
        <span className="text-xs font-semibold text-seafoam">/ 100</span>
      </span>
    </div>
  )
}

/** What makes Paws&Found different, as a bento of tiles of different weight. */
export function FeatureBento() {
  return (
    <section aria-labelledby="bento-heading" className="py-12 sm:py-16">
      <div className="mx-auto flex w-full max-w-[88rem] flex-col gap-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 id="bento-heading" className="text-[1.75rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.4rem]">
            {t('home.bento.title')}
          </h2>
          <p className="mt-1 text-fg sm:text-lg">{t('home.bento.lead')}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-6 md:grid-rows-[auto_auto]">
          <Tile icon={HeartHandshake} title={t('home.bento.matchTitle')} body={t('home.bento.matchBody')} className="md:col-span-4" tone="dark">
            <div className="mt-2 flex flex-wrap items-center gap-5">
              <ScoreRing value={85} />
              <ul className="flex flex-col gap-1.5 text-sm">
                {['species', 'place', 'colour', 'size'].map((key) => (
                  <li key={key} className="flex items-center gap-2"><span aria-hidden="true" className="size-2 rounded-full bg-accent" />{t(`home.bento.signals.${key}`)}</li>
                ))}
              </ul>
              <span className="text-xs text-seafoam/80">{t('home.bento.example')}</span>
            </div>
          </Tile>
          <Tile icon={Sparkles} title={t('home.bento.aiTitle')} body={t('home.bento.aiBody')} className="md:col-span-2" tone="warm">
            <div className="mt-auto flex flex-wrap gap-1.5">
              {['dog', 'brown', 'medium'].map((key, index) => (
                <span key={key} className="bento-chip rounded-pill bg-panel px-3 py-1 text-sm font-bold text-brand-deep shadow-card" style={{ '--i': index }}>
                  ✓ {t(`home.bento.chips.${key}`)}
                </span>
              ))}
            </div>
          </Tile>
          <Tile icon={MapPin} title={t('home.bento.mapTitle')} body={t('home.bento.mapBody')} className="md:col-span-2">
            <div aria-hidden="true" className="relative mt-auto h-24 overflow-hidden rounded-card bg-seafoam">
              <span className="bento-pulse absolute top-1/2 left-1/2 size-20 -translate-1/2 rounded-full border-2 border-brand/50 bg-brand/15" />
              <MapPin className="absolute top-1/2 left-1/2 -translate-1/2 text-brand-deep" size={22} />
            </div>
          </Tile>
          <Tile icon={ShieldCheck} title={t('home.bento.verifyTitle')} body={t('home.bento.verifyBody')} className="md:col-span-2">
            <ol aria-hidden="true" className="mt-auto flex items-center gap-2 text-xs font-bold text-brand-deep">
              {['submitted', 'reviewed', 'published'].map((key, index) => (
                <li key={key} className="bento-chip flex items-center gap-2" style={{ '--i': index }}>
                  {index > 0 && <span className="h-0.5 w-5 bg-brand/40" />}
                  <span className="rounded-pill bg-brand-soft px-2.5 py-1">✓ {t(`home.bento.steps.${key}`)}</span>
                </li>
              ))}
            </ol>
          </Tile>
          <Tile icon={Camera} title={t('home.bento.photoTitle')} body={t('home.bento.photoBody')} className="md:col-span-2">
            <div aria-hidden="true" className="mt-auto flex flex-wrap gap-1.5 text-xs font-bold">
              {['gps', 'camera', 'date'].map((key, index) => (
                <span key={key} className="bento-chip rounded-pill bg-surface-muted px-2.5 py-1 text-fg-muted line-through decoration-lost decoration-2" style={{ '--i': index }}>
                  {t(`home.bento.meta.${key}`)}
                </span>
              ))}
            </div>
          </Tile>
          <Tile icon={Languages} title={t('home.bento.langTitle')} body={t('home.bento.langBody')} className="md:col-span-3" tone="warm" />
          <Tile icon={Smartphone} title={t('home.bento.appTitle')} body={t('home.bento.appBody')} className="md:col-span-3" />
        </div>
      </div>
    </section>
  )
}
