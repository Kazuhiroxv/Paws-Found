import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, House } from 'lucide-react'
import aboutIntro from '@/assets/img-007-about-intro.jpg'
import landscape from '@/assets/img-021-landscape-strip.webp'
import { Container } from '@/components/ui'
import { RadarOrnament, RouteOrnament } from '@/components/Ornament'
import { PatternVeil } from '@/components/PatternVeil'
import { useHashScroll } from '@/hooks/useHashScroll'
import { useRevealOnce } from '@/hooks/useMotion'
import { cn } from '@/utils/cn'
import { RolesStory } from './AboutShowcase'
import { JourneyStory } from './AboutJourney'
import { AboutHero } from './AboutHero'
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
      <RolesStory />
      <Technology />
      <BuiltForHere />
      <Closing />
    </div>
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

/**
 * The journey home (a horizontal story, AboutJourney.jsx), then who the
 * coordinators are, said once, where the journey needs them.
 */
function Journey() {
  return (
    <>
      <JourneyStory />
      <section data-reveal aria-label={t('about.coordinatorsTitle')} className="bg-seafoam pb-14 sm:pb-20">
        <Container>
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
    </>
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
