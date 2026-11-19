import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import aboutHero from '@/assets/img-034-about-hero.webp'
import aboutIntro from '@/assets/img-007-about-intro.jpg'
import reunionHome from '@/assets/img-015-reunion-home.jpg'
import landscape from '@/assets/img-021-landscape-strip.webp'
import lostPhoto from '@/assets/pet-001-milo-1.jpg'
import foundPhoto from '@/assets/pet-002-dog.jpg'
import { Container } from '@/components/ui'
import { useHashScroll } from '@/hooks/useHashScroll'
import { cn } from '@/utils/cn'
import { t, tList } from '@/i18n'

/**
 * About — the journey home (composition pass, 2026-11-18).
 *
 * A photograph-led story: the reunion in the hero, the problem beside a large
 * street photograph, then the journey as one canvas — four stops of different
 * sizes joined by the amber route, ending at a pet back home — what a Pet
 * Coordinator does, technology on one side and people on the other, built for
 * here over the neighbourhood, and the way onward into the sunset footer.
 */
export function AboutPage() {
  useHashScroll()
  return (
    <div className="-my-8 flex flex-col">
      <AboutHero />
      <WhyItExists />
      <Journey />
      <Technology />
      <BuiltForHere />
      <Closing />
    </div>
  )
}

/** The reunion photograph is the band from lg; its left is a soft ivory field for the words. */
function AboutHero() {
  return (
    <section className="relative isolate overflow-hidden bg-warm-band">
      <title>{`${t('nav.about')} · Paws&Found`}</title>
      <picture>
        <source media="(min-width: 64rem)" srcSet={aboutHero} />
        <img
          src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
          alt=""
          className="absolute inset-0 -z-10 hidden size-full object-cover object-[68%_40%] lg:block"
          fetchPriority="high"
        />
      </picture>
      <Container className="relative flex flex-col gap-6 pt-10 pb-10 sm:pt-14 lg:min-h-[32rem] lg:justify-center lg:pb-20 xl:min-h-[36rem]">
        <div className="flex max-w-xl flex-col gap-4 lg:max-w-[36%] xl:max-w-[38%]">
          <h1 className="text-[2.6rem] leading-[1.02] font-extrabold tracking-[-0.03em] text-balance text-brand-deep sm:text-[3.4rem] xl:text-[3.9rem]">
            {t('about.title')}
          </h1>
          <p className="text-lg leading-relaxed text-fg">{t('about.lead')}</p>
        </div>
        {/* Phones and tablets: the reunion after the words, cropped to the three of them. */}
        <img src={aboutHero} alt="" className="aspect-[4/3] w-full rounded-[1.75rem] object-cover object-[78%_45%] sm:aspect-[16/9] lg:hidden" />
      </Container>
      {/* The route starts here, along the foot of the hero. */}
      <svg aria-hidden="true" viewBox="0 0 1440 40" preserveAspectRatio="none" className="absolute inset-x-0 bottom-3 hidden h-6 w-full lg:block">
        <path d="M0 20C360 4 720 36 1080 18S1380 10 1440 16" fill="none" className="stroke-accent" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </section>
  )
}

/** The street photograph large; the problem and the pull statement beside it. */
function WhyItExists() {
  return (
    <section aria-labelledby="why-heading" className="bg-surface py-12 sm:py-16">
      <Container className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14">
        <img
          src={aboutIntro}
          alt={t('about.introAlt')}
          loading="lazy"
          className="aspect-[4/3] w-full rounded-[2.5rem] object-cover object-[50%_60%] shadow-raised"
        />
        <div className="flex flex-col gap-5">
          <h2 id="why-heading" className="text-[2rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.7rem]">{t('about.whyTitle')}</h2>
          <p className="text-lg leading-relaxed text-fg">{t('about.whyP1')}</p>
          <p className="max-w-lg border-l-4 border-accent pl-5 text-[1.45rem] leading-snug font-extrabold text-brand-deep sm:text-[1.75rem]">
            {t('about.whyPull')}
          </p>
        </div>
      </Container>
    </section>
  )
}

/**
 * The journey: a real sequence, so an ordered list. From lg the four stops sit
 * on a two-column canvas at different sizes and heights, with the amber route
 * drawn behind them; below lg they read straight down, beside a vertical route.
 */
function Journey() {
  return (
    <section id="journey" tabIndex={-1} aria-labelledby="journey-heading" className="relative isolate scroll-mt-24 overflow-hidden bg-seafoam pt-12 pb-14 outline-none sm:pt-16 sm:pb-20">
      <svg aria-hidden="true" viewBox="0 0 1440 220" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-56 w-full">
        <path d="M0 120C320 60 560 180 880 120S1260 60 1440 100V220H0Z" className="fill-seafoam-strong/70" />
      </svg>
      <Container className="relative flex flex-col gap-10">
        <div className="max-w-2xl">
          <h2 id="journey-heading" className="text-[2rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.7rem]">{t('about.journeyTitle')}</h2>
          <p className="mt-2 text-lg text-fg">{t('about.journeyLead')}</p>
        </div>

        <div className="relative">
          {/* The route across the canvas, behind the stops (lg). */}
          <svg aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 hidden size-full lg:block">
            <path
              d="M230 120C420 60 560 60 700 160S760 380 520 460S180 520 240 640S560 700 760 760S860 900 900 960"
              fill="none"
              className="stroke-accent"
              strokeWidth="3"
              strokeDasharray="2 12"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {/* Phones and tablets: the route runs down the left. */}
          <span aria-hidden="true" className="absolute top-4 bottom-4 left-[1.15rem] w-0 border-l-[3px] border-dashed border-accent lg:hidden" />

          <ol className="flex flex-col gap-12 lg:grid lg:grid-cols-12 lg:gap-x-8 lg:gap-y-6">
            <Stop index={0} id="report" photos={[lostPhoto]} className="lg:col-span-6" photoClass="aspect-[5/4]" />
            <Stop index={1} id="review" photos={[foundPhoto]} className="lg:col-span-5 lg:col-start-8 lg:mt-24" photoClass="aspect-[16/10]" small />
            <Stop index={2} id="compare" photos={[lostPhoto, foundPhoto]} className="lg:col-span-7 lg:mt-4" photoClass="aspect-square" pair />
            <Stop index={3} id="home" photos={[reunionHome]} className="lg:col-span-5 lg:col-start-8 lg:mt-28" photoClass="aspect-[4/5]" destination />
          </ol>
        </div>

        {/* Who the coordinators are, said once, where the journey needs them. */}
        <div className="grid gap-5 rounded-[2rem] bg-panel/95 p-6 shadow-raised sm:p-8 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-10">
          <h3 className="text-2xl font-extrabold tracking-tight text-brand-deep">{t('about.coordinatorsTitle')}</h3>
          <div>
            <ul className="flex flex-col divide-y divide-border">
              {tList('about.coordinators').map((line) => (
                <li key={line} className="py-2.5 text-fg first:pt-0">{line}</li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-fg-muted">{t('about.coordinatorsNot')}</p>
          </div>
        </div>
      </Container>
    </section>
  )
}

/**
 * One stop. The caption panel overlaps the photograph's lower edge, so the
 * words and the picture read as one object; the destination is the largest.
 */
function Stop({ index, id, photos, className, photoClass, small = false, pair = false, destination = false }) {
  return (
    <li className={cn('relative pl-12 lg:pl-0', className)}>
      <span aria-hidden="true" className="absolute top-0 left-0 z-10 flex size-10 items-center justify-center rounded-full bg-accent text-lg font-extrabold text-fg ring-4 ring-seafoam lg:-top-4 lg:-left-4 lg:size-12">
        {index + 1}
      </span>
      <div className={cn('flex gap-3', pair && 'gap-3 sm:gap-4')}>
        {photos.map((photo, i) => (
          <img
            key={i}
            src={photo}
            alt={i === 0 ? t(`about.journey.${id}Alt`) : ''}
            loading="lazy"
            className={cn(
              'w-full min-w-0 flex-1 object-cover object-[50%_40%] shadow-raised',
              photoClass,
              pair ? 'rounded-[1.5rem]' : 'rounded-[2rem]',
              destination && 'ring-4 ring-accent/60',
            )}
          />
        ))}
      </div>
      <div
        className={cn(
          'relative z-10 mt-3 flex flex-col gap-1 rounded-[1.5rem] bg-panel p-5 shadow-card lg:-mt-14 lg:mr-6 lg:ml-10',
          small && 'lg:mr-0 lg:ml-6',
          destination && 'bg-warm-band ring-1 ring-accent/40',
        )}
      >
        <p className="text-sm font-bold text-brand-hover">{t(`about.journey.${id}Who`)}</p>
        <h3 className="text-2xl font-extrabold text-brand-deep">{t(`about.journey.${id}`)}</h3>
        <p className="text-fg">{t(`about.journey.${id}Body`)}</p>
      </div>
    </li>
  )
}

/** Technology on one side, people on the other, the rule between them. */
function Technology() {
  return (
    <section aria-labelledby="tech-heading" className="bg-surface py-12 sm:py-16">
      <Container className="flex flex-col gap-8">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div className="max-w-2xl">
            <h2 id="tech-heading" className="text-[2rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.7rem]">{t('about.techTitle')}</h2>
            <p className="mt-2 text-lg text-fg">{t('about.techLead')}</p>
          </div>
        </div>

        <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-6">
          <Side title={t('about.techHelpTitle')} items={tList('about.tech')} tone="seafoam" />
          {/* The hand-over: suggestions go one way, decisions come back. */}
          <div className="flex items-center justify-center lg:flex-col lg:gap-3">
            <ArrowRight size={28} className="hidden text-accent-hover lg:block" aria-hidden="true" />
            <p className="rounded-pill bg-accent px-5 py-3 text-center text-lg font-extrabold text-fg shadow-card lg:max-w-[13rem]">{t('about.techRule')}</p>
            <ArrowRight size={28} className="hidden text-accent-hover lg:block" aria-hidden="true" />
          </div>
          <Side title={t('about.techPeopleTitle')} items={tList('about.people')} tone="deep" />
        </div>
        <p className="text-center text-fg-muted">{t('about.techNever')}</p>
      </Container>
    </section>
  )
}

function Side({ title, items, tone }) {
  const deep = tone === 'deep'
  return (
    <div className={cn('rounded-[2rem] p-6 sm:p-7', deep ? 'bg-brand-deep text-fg-inverted' : 'bg-seafoam text-fg')}>
      <h3 className={cn('text-xl font-extrabold', deep ? 'text-fg-inverted' : 'text-brand-deep')}>{title}</h3>
      <dl className={cn('mt-4 flex flex-col divide-y', deep ? 'divide-seafoam/20' : 'divide-brand/15')}>
        {items.map((item) => (
          <div key={item.title} className="py-3 first:pt-0">
            <dt className="font-bold">{item.title}</dt>
            <dd className={cn('mt-0.5 text-sm', deep ? 'text-seafoam' : 'text-fg')}>{item.body}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** The three principles over one environment: the neighbourhood landscape. */
function BuiltForHere() {
  return (
    <section aria-labelledby="local-heading" className="relative isolate overflow-hidden bg-warm-band pt-12 pb-40 sm:pt-16 sm:pb-56 lg:pb-64">
      <img src={landscape} alt="" loading="lazy" className="absolute inset-x-0 bottom-0 -z-10 h-48 w-full object-cover object-bottom sm:h-64 lg:h-80" />
      <Container className="flex flex-col gap-8">
        <h2 id="local-heading" className="text-[2rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.6rem]">{t('about.localTitle')}</h2>
        <dl className="grid gap-4 md:grid-cols-3">
          {['barangay', 'terms', 'mobile'].map((key) => (
            <div key={key} className="rounded-[1.5rem] border-t-4 border-accent bg-panel/90 p-5 shadow-card">
              <dt className="text-xl font-extrabold text-fg">{t(`about.local.${key}`)}</dt>
              <dd className="mt-1.5 text-fg">{t(`about.local.${key}Body`)}</dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  )
}

/** Destination reached: the ways onward and the honest note, before the sunset footer. */
function Closing() {
  return (
    <section aria-labelledby="closing-heading" className="relative isolate overflow-hidden bg-brand-deep py-12 text-fg-inverted sm:py-14">
      <svg aria-hidden="true" viewBox="0 0 1440 200" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 size-full">
        <path d="M0 60C300 30 520 110 760 70S1180 30 1300 80" fill="none" className="stroke-accent/70" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <Container className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-16">
        <div className="flex flex-col gap-5">
          <h2 id="closing-heading" className="text-[2rem] leading-tight font-extrabold tracking-tight sm:text-[2.5rem]">{t('about.closingTitle')}</h2>
          <ul className="flex flex-wrap gap-2.5">
            {[
              { to: '/report/lost', key: 'report', tone: 'bg-accent text-fg hover:bg-accent-hover' },
              { to: '/report/found', key: 'found', tone: 'bg-seafoam text-brand-deep hover:bg-seafoam-strong' },
              { to: '/explore', key: 'explore', tone: 'text-fg-inverted ring-1 ring-seafoam/50 hover:bg-fg-inverted/10' },
              { to: '/help', key: 'help', tone: 'text-fg-inverted ring-1 ring-seafoam/50 hover:bg-fg-inverted/10' },
            ].map((item) => (
              <li key={item.key}>
                <Link to={item.to} className={cn('inline-flex min-h-11 items-center gap-2 rounded-pill px-4 py-2 text-sm font-bold transition-colors', item.tone)}>
                  {t(`about.closing.${item.key}`)}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="text-sm text-seafoam" data-about-academic="">
          <h3 className="text-lg font-bold text-fg-inverted">{t('about.buildTitle')}</h3>
          <p className="mt-2">{t('about.buildBody')}</p>
          <p className="mt-2">
            {t('about.academic')}{' '}
            <Link to="/disclaimer" className="font-semibold text-fg-inverted underline underline-offset-4">{t('about.readDisclaimer')}</Link>
          </p>
        </div>
      </Container>
    </section>
  )
}
