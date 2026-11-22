import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, House } from 'lucide-react'
import aboutHero from '@/assets/img-034-about-hero.webp'
import aboutIntro from '@/assets/img-007-about-intro.jpg'
import reunionHome from '@/assets/img-015-reunion-home.jpg'
import landscape from '@/assets/img-021-landscape-strip.webp'
import lostPhoto from '@/assets/pet-001-milo-1.jpg'
import foundPhoto from '@/assets/pet-002-dog.jpg'
import { Container } from '@/components/ui'
import { RadarOrnament, RouteOrnament } from '@/components/Ornament'
import { PatternVeil } from '@/components/PatternVeil'
import { useHashScroll } from '@/hooks/useHashScroll'
import { motionAllowed, useRevealOnce } from '@/hooks/useMotion'
import { cn } from '@/utils/cn'
import { t, tList } from '@/i18n'

/**
 * About — the journey home (motion pass, 2026-11-21).
 *
 * A photograph-led story told in motion: the hero settles in, the journey's
 * route draws itself across the canvas as you reach it, each stop appearing as
 * the line arrives and a traveller walking it to the home at the end; the
 * hand-over from technology to people is drawn as a line between the two
 * sides. The shared motion vocabulary is in useMotion.js; reduced motion shows
 * every final state at once.
 */
export function AboutPage() {
  useHashScroll()
  const root = useRef(null)
  useRevealOnce(root)
  return (
    <div ref={root} className="-my-8 flex flex-col">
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
          className="image-settle absolute inset-0 -z-10 hidden size-full object-cover object-[68%_40%] lg:block"
          fetchPriority="high"
        />
      </picture>
      <Container className="relative flex flex-col gap-6 pt-10 pb-10 sm:pt-14 lg:min-h-[32rem] lg:justify-center lg:pb-20 xl:min-h-[36rem]">
        <div className="flex max-w-xl flex-col gap-4 lg:max-w-[36%] xl:max-w-[38%]">
          <h1 className="rise-in text-[2.6rem] leading-[1.02] font-extrabold tracking-[-0.03em] text-balance text-brand-deep sm:text-[3.4rem] xl:text-[3.9rem]">
            {t('about.title')}
          </h1>
          <p className="rise-in text-lg leading-relaxed text-fg" style={{ '--i': 1 }}>{t('about.lead')}</p>
          <a href="#journey" className="rise-in group inline-flex items-center gap-2 self-start font-bold text-brand-hover" style={{ '--i': 2 }}>
            {t('about.journeyTitle')}
            <ArrowDown size={17} className="transition-transform group-hover:translate-y-0.5 motion-reduce:transition-none" aria-hidden="true" />
          </a>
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

/** The street photograph large, drifting a little as it passes; the problem and the pull statement beside it. */
function WhyItExists() {
  return (
    <section data-reveal aria-labelledby="why-heading" className="relative isolate overflow-hidden bg-surface py-12 sm:py-16">
      <PatternVeil className="opacity-70" />
      <RadarOrnament tone="amber" size={640} strength={1.8} className="-top-40 -right-56" />
      <Container className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14">
        <div className="overflow-hidden rounded-[2.5rem] shadow-raised">
          <img src={aboutIntro} alt={t('about.introAlt')} loading="lazy" className="depth-scroll aspect-[4/3] w-full object-cover object-[50%_60%]" />
        </div>
        <div className="flex flex-col gap-5">
          <h2 id="why-heading" className="soft-enter text-[2rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.7rem]">{t('about.whyTitle')}</h2>
          <p className="soft-enter text-lg leading-relaxed text-fg" style={{ '--i': 1 }}>{t('about.whyP1')}</p>
          <p className="soft-enter max-w-lg border-l-4 border-accent pl-5 text-[1.45rem] leading-snug font-extrabold text-brand-deep sm:text-[1.75rem]" style={{ '--i': 2 }}>
            {t('about.whyPull')}
          </p>
        </div>
      </Container>
    </section>
  )
}

/** The journey's route across the canvas (lg), in the canvas's own 0..1000 units. */
const JOURNEY_ROUTE = 'M250 70C430 30 560 60 690 150S760 360 540 450S170 520 230 640S540 690 740 740S880 880 905 975'

/**
 * The journey: a real sequence, so an ordered list. From lg the four stops sit
 * on a two-column canvas at different sizes and heights; the route draws
 * itself through them as the section arrives, each stop appearing as the line
 * reaches it, and a traveller walks it to the home at the end. Below lg they
 * read straight down beside a vertical route.
 */
function Journey() {
  return (
    <section
      id="journey" data-reveal
      tabIndex={-1}
      aria-labelledby="journey-heading"
      className="relative isolate scroll-mt-24 overflow-hidden bg-seafoam pt-12 pb-14 outline-none sm:pt-16 sm:pb-20"
    >
      <PatternVeil scale="near" className="opacity-80" />
      <svg aria-hidden="true" viewBox="0 0 1440 220" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-56 w-full">
        <path d="M0 120C320 60 560 180 880 120S1260 60 1440 100V220H0Z" className="fill-seafoam-strong/70" />
      </svg>
      <Container className="relative flex flex-col gap-10">
        <div className="max-w-2xl">
          <h2 id="journey-heading" className="soft-enter text-[2rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.7rem]">{t('about.journeyTitle')}</h2>
          <p className="soft-enter mt-2 text-lg text-fg" style={{ '--i': 1 }}>{t('about.journeyLead')}</p>
        </div>

        <div className="relative">
          {/* The route (lg): a soft road always there, the dotted path drawn on it. */}
          <svg aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 hidden size-full overflow-visible lg:block">
            <defs>
              <mask id="journey-route-reveal" maskUnits="userSpaceOnUse" x="-100" y="-100" width="1200" height="1200">
                <path d={JOURNEY_ROUTE} pathLength="1" fill="none" stroke="#fff" strokeWidth="60" className="route-draw" style={{ transitionDuration: '2600ms' }} />
              </mask>
            </defs>
            <path d={JOURNEY_ROUTE} fill="none" stroke="#fbe7cc" strokeOpacity="0.9" strokeWidth="26" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <path
              d={JOURNEY_ROUTE}
              mask="url(#journey-route-reveal)"
              fill="none"
              stroke="#e8902a"
              strokeWidth="3.5"
              strokeDasharray="2 11"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            <JourneyTraveller />
          </svg>
          {/* Phones and tablets: the route runs down the left. */}
          <span aria-hidden="true" className="absolute top-4 bottom-4 left-[1.15rem] w-0 border-l-[3px] border-dashed border-accent lg:hidden" />

          <ol className="flex flex-col gap-12 lg:grid lg:grid-cols-12 lg:gap-x-8 lg:gap-y-4">
            <Stop index={0} delay={300} id="report" photos={[lostPhoto]} className="lg:col-span-6" photoClass="aspect-[5/4]" />
            <Stop index={1} delay={900} id="review" photos={[foundPhoto]} className="lg:col-span-5 lg:col-start-8 lg:mt-20" photoClass="aspect-[16/10]" small />
            <Stop index={2} delay={1500} id="compare" photos={[lostPhoto, foundPhoto]} className="lg:col-span-7 lg:-mt-10" photoClass="aspect-square" pair />
            <Stop index={3} delay={2100} id="home" photos={[reunionHome]} className="lg:col-span-5 lg:col-start-8 lg:mt-12" photoClass="aspect-[4/5]" destination />
          </ol>
        </div>

        {/* Who the coordinators are, said once, where the journey needs them. */}
        <div className="soft-enter grid gap-5 rounded-[2rem] bg-brand-deep p-6 text-fg-inverted shadow-raised sm:p-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-12">
          <div>
            <h3 className="text-2xl font-extrabold tracking-tight">{t('about.coordinatorsTitle')}</h3>
            <p className="mt-3 text-sm text-seafoam">{t('about.coordinatorsNot')}</p>
          </div>
          <ul className="flex flex-col divide-y divide-seafoam/20">
            {tList('about.coordinators').map((line, index) => (
              <li key={line} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                <span aria-hidden="true" className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-extrabold text-fg">{index + 1}</span>
                {line}
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
  )
}

/**
 * A traveller walking the journey route to the home, every few seconds, once
 * the route has drawn. SVG animateMotion so it follows the drawn path at any
 * width; not drawn under reduced motion.
 */
function JourneyTraveller() {
  const [allowed] = useState(motionAllowed)
  if (!allowed) return null
  return (
    <circle r="8" opacity="0" fill="#f4a340" stroke="#fff" strokeWidth="3" vectorEffect="non-scaling-stroke">
      <animateMotion dur="11s" begin="3s" repeatCount="indefinite" path={JOURNEY_ROUTE} calcMode="linear" />
      <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.06;0.92;1" dur="11s" begin="3s" repeatCount="indefinite" />
    </circle>
  )
}

/**
 * One stop. The caption panel overlaps the photograph's lower edge, so the
 * words and the picture read as one object; the destination is the largest
 * and breathes once in a while. Each appears as the route reaches it.
 */
function Stop({ index, delay, id, photos, className, photoClass, small = false, pair = false, destination = false }) {
  return (
    <li className={cn('route-stop relative pl-12 lg:pl-0', className)} style={{ '--stop-delay': `${delay}ms` }}>
      <span aria-hidden="true" className="absolute top-0 left-0 z-10 flex size-10 items-center justify-center lg:-top-4 lg:-left-4 lg:size-12">
        {destination && <span className="arrival-pulse absolute inset-0 rounded-full bg-accent" />}
        <span className="relative flex size-full items-center justify-center rounded-full bg-accent text-lg font-extrabold text-fg ring-4 ring-seafoam">
          {destination ? <House size={20} /> : index + 1}
        </span>
      </span>
      <div className={cn('flex gap-3', pair && 'sm:gap-4')}>
        {photos.map((photo, i) => (
          <div
            key={i}
            className={cn(
              'photo-lift min-w-0 flex-1 overflow-hidden shadow-raised',
              pair ? 'rounded-[1.5rem]' : 'rounded-[2rem]',
              destination && 'ring-4 ring-accent/60',
            )}
          >
            <img
              src={photo}
              alt={i === 0 ? t(`about.journey.${id}Alt`) : ''}
              loading="lazy"
              className={cn('depth-scroll w-full object-cover object-[50%_40%]', photoClass)}
            />
          </div>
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
        <h3 className="text-2xl font-extrabold text-brand-deep">
          <span className="sr-only">{index + 1}. </span>
          {t(`about.journey.${id}`)}
        </h3>
        <p className="text-fg">{t(`about.journey.${id}Body`)}</p>
      </div>
    </li>
  )
}

/**
 * Technology on one side, people on the other, and the hand-over between
 * them: one line from the suggestions to the decisions, a dot travelling it,
 * the rule written on it.
 */
function Technology() {
  return (
    <section data-reveal aria-labelledby="tech-heading" className="relative isolate overflow-hidden bg-surface py-12 sm:py-16">
      <PatternVeil className="opacity-60" />
      <RouteOrnament size={600} strength={1.7} className="top-10 -left-44" />
      <RadarOrnament size={560} strength={1.5} className="-top-56 -right-48" />
      <Container className="flex flex-col gap-8">
        <div className="max-w-2xl">
          <h2 id="tech-heading" className="soft-enter text-[2rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.7rem]">{t('about.techTitle')}</h2>
          <p className="soft-enter mt-2 text-lg text-fg" style={{ '--i': 1 }}>{t('about.techLead')}</p>
        </div>

        <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_15rem_minmax(0,1fr)] lg:gap-0">
          <Side title={t('about.techHelpTitle')} items={tList('about.tech')} tone="seafoam" i={2} fromX="-28px" />
          {/* The hand-over. */}
          <div className="relative flex flex-col items-center justify-center gap-3 py-2 lg:py-0" aria-hidden="false">
            <span aria-hidden="true" className="draw-x absolute top-1/2 right-0 left-0 hidden border-t-[3px] border-dashed border-accent lg:block" style={{ '--i': 3 }} />
            <span aria-hidden="true" className="travel-x absolute top-1/2 hidden size-3 -translate-y-1/2 rounded-full bg-accent-hover ring-4 ring-surface lg:block" />
            <ArrowDown size={22} className="text-accent-hover lg:hidden" aria-hidden="true" />
            <p className="label-pop relative z-10 max-w-[10.5rem] rounded-[1.25rem] bg-accent px-4 py-3 text-center font-extrabold text-fg shadow-raised" style={{ '--i': 3 }}>
              {t('about.techRule')}
            </p>
            <ArrowDown size={22} className="text-accent-hover lg:hidden" aria-hidden="true" />
          </div>
          <Side title={t('about.techPeopleTitle')} items={tList('about.people')} tone="deep" i={4} fromX="28px" />
        </div>
        <p className="soft-enter text-center text-fg-muted" style={{ '--i': 5 }}>{t('about.techNever')}</p>
      </Container>
    </section>
  )
}

function Side({ title, items, tone, i, fromX }) {
  const deep = tone === 'deep'
  return (
    <div className={cn('soft-enter h-full rounded-[2rem] p-6 sm:p-7', deep ? 'bg-brand-deep text-fg-inverted' : 'bg-seafoam text-fg')} style={{ '--i': i, '--from-x': fromX }}>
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

/**
 * The three principles as columns on the ivory band, the neighbourhood
 * landscape rising beneath them (faded in at its top edge) rather than cards
 * floating over the artwork.
 */
function BuiltForHere() {
  return (
    <section data-reveal aria-labelledby="local-heading" className="relative isolate overflow-hidden bg-warm-band pt-12 sm:pt-16">
      <Container className="flex flex-col gap-8">
        <h2 id="local-heading" className="soft-enter text-[2rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.6rem]">{t('about.localTitle')}</h2>
        <dl className="grid gap-6 md:grid-cols-3 md:gap-10">
          {['barangay', 'terms', 'mobile'].map((key, index) => (
            <div key={key} className="soft-enter border-t-4 border-accent pt-4" style={{ '--i': index + 1 }}>
              <dt className="text-xl font-extrabold text-fg">{t(`about.local.${key}`)}</dt>
              <dd className="mt-1.5 text-fg">{t(`about.local.${key}Body`)}</dd>
            </div>
          ))}
        </dl>
      </Container>
      <div className="relative mt-8 h-44 overflow-hidden sm:h-60 lg:h-72 [mask-image:linear-gradient(to_bottom,transparent,black_35%)]">
        <img src={landscape} alt="" loading="lazy" className="depth-scroll absolute inset-0 size-full object-cover object-bottom" />
      </div>
    </section>
  )
}

/** Destination reached: the route arrives at home; the ways onward and the honest note, before the sunset footer. */
function Closing() {
  return (
    <section data-reveal aria-labelledby="closing-heading" className="relative isolate overflow-hidden bg-brand-deep py-12 text-fg-inverted sm:py-14">
      <RadarOrnament tone="amber" size={640} strength={2.6} className="-bottom-72 -left-40" />
      <svg aria-hidden="true" viewBox="0 0 1440 200" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 size-full">
        <defs>
          <mask id="closing-route-reveal" maskUnits="userSpaceOnUse" x="-50" y="-50" width="1540" height="300">
            <path d="M0 60C300 30 520 110 760 70S1180 30 1330 64" pathLength="1" fill="none" stroke="#fff" strokeWidth="30" className="route-draw" />
          </mask>
        </defs>
        <path d="M0 60C300 30 520 110 760 70S1180 30 1330 64" mask="url(#closing-route-reveal)" fill="none" className="stroke-accent/70" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {/* Home, where the route arrives (desktop). */}
      <span aria-hidden="true" className="absolute top-[1.4rem] right-[7.5%] hidden size-11 lg:block">
        <span className="arrival-pulse absolute inset-0 rounded-full bg-accent" />
        <span className="relative flex size-full items-center justify-center rounded-full bg-accent text-fg shadow-raised">
          <House size={20} />
        </span>
      </span>
      <Container className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-16">
        <div className="flex flex-col gap-5">
          <h2 id="closing-heading" className="soft-enter text-[2rem] leading-tight font-extrabold tracking-tight sm:text-[2.5rem]">{t('about.closingTitle')}</h2>
          <ul className="soft-enter grid gap-2.5 sm:grid-cols-2 xl:max-w-xl" style={{ '--i': 1 }}>
            {[
              { to: '/report/lost', key: 'report', tone: 'bg-accent text-fg hover:bg-accent-hover' },
              { to: '/report/found', key: 'found', tone: 'bg-seafoam text-brand-deep hover:bg-seafoam-strong' },
              { to: '/explore', key: 'explore', tone: 'text-fg-inverted ring-1 ring-seafoam/50 hover:bg-fg-inverted/10' },
              { to: '/help', key: 'help', tone: 'text-fg-inverted ring-1 ring-seafoam/50 hover:bg-fg-inverted/10' },
            ].map((item) => (
              <li key={item.key}>
                <Link
                  to={item.to}
                  className={cn('group flex min-h-12 items-center justify-between gap-2 rounded-[0.9rem] px-4 py-2 font-bold transition-colors active:scale-[0.98] motion-reduce:active:scale-100', item.tone)}
                >
                  {t(`about.closing.${item.key}`)}
                  <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="soft-enter text-sm text-seafoam" style={{ '--i': 2 }} data-about-academic="">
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
