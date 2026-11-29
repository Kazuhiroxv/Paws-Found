import { ArrowDown, House } from 'lucide-react'
import aboutDog from '@/assets/img-036-about-hero.webp'
import aboutDogSmall from '@/assets/img-036-about-hero-sm.webp'
import { t } from '@/i18n'

/**
 * About's opening: "a place called home" (hero art-direction pass, 29 Nov 2026).
 *
 * Different from Help on purpose: the photograph (IMG-036, an Aspin resting in
 * an open doorway) is framed like a doorway itself, inset with an offset amber
 * outline, and the headline is the large editorial statement. The journey
 * begins here: a route starts under the words, draws slowly across to the
 * doorstep, where a home marker arrives, then runs down out of the hero into
 * the story below. Calm motion, drawn once; nothing loops. Phones: heading,
 * lead, photo, the journey link.
 *
 * The route lives in hero coordinates (0..1000 each way) and the HTML marker is
 * placed at the same point in percent, so the two always meet.
 */
const ROUTE = 'M70 870C220 930 380 800 520 840S660 900 735 800L735 1000'
const ARRIVAL = { x: 73.5, y: 80 }

export function AboutHero() {
  return (
    <section className="about-hero relative isolate overflow-hidden bg-warm-band">
      <title>{`${t('nav.about')} · Paws&Found`}</title>
      {/* Layer 1: a deep-teal floor the doorway stands on (from lg). */}
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 hidden h-[9%] bg-seafoam lg:block" />

      <div className="relative mx-auto grid w-full max-w-[90rem] gap-8 px-4 pt-10 pb-12 sm:px-6 lg:min-h-[38rem] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-12 lg:px-8 lg:pt-14 lg:pb-24 xl:min-h-[40rem]">
        {/* Layer 4: the statement. */}
        <div className="relative z-10 flex flex-col gap-5">
          <h1 className="rise-in text-[2.8rem] leading-[0.98] font-extrabold tracking-[-0.035em] text-balance text-brand-deep sm:text-[3.8rem] xl:text-[4.6rem]">
            {t('about.title')}
          </h1>
          <p className="rise-in max-w-lg text-lg leading-relaxed text-fg sm:text-xl" style={{ '--i': 1 }}>{t('about.lead')}</p>
          <a
            href="#journey"
            className="rise-in group mt-2 inline-flex min-h-11 items-center gap-2 self-start rounded-pill bg-brand-deep px-5 font-bold text-fg-inverted shadow-card transition hover:bg-brand-hover focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
            style={{ '--i': 2 }}
          >
            {t('about.journeyTitle')}
            <ArrowDown size={17} className="journey-nudge transition-transform group-hover:translate-y-0.5 motion-reduce:transition-none" aria-hidden="true" />
          </a>
        </div>

        {/* Layer 2: the photograph, framed like the doorway it shows. */}
        <figure className="relative">
          <span aria-hidden="true" className="absolute -top-4 -right-4 bottom-4 left-4 rounded-t-[3rem] rounded-b-card border-[3px] border-accent/70 sm:-top-5 sm:-right-5" />
          <div className="relative overflow-hidden rounded-t-[3rem] rounded-b-card shadow-raised">
            <img
              src={aboutDog}
              srcSet={`${aboutDogSmall} 800w, ${aboutDog} 1600w`}
              sizes="(min-width: 64rem) 55vw, 100vw"
              width="1600"
              height="900"
              alt={t('about.heroAlt')}
              fetchPriority="high"
              className="hero-photo-in aspect-[16/11] w-full object-cover object-[60%_50%] sm:aspect-[16/10]"
            />
          </div>
        </figure>
      </div>

      {/* Layer 3: the journey's first stretch (from lg), drawn once. */}
      <svg aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 z-20 hidden size-full lg:block">
        <defs>
          <mask id="about-route-mask" maskUnits="userSpaceOnUse" x="-50" y="-50" width="1100" height="1100">
            <path d={ROUTE} pathLength="1" fill="none" stroke="#fff" strokeWidth="40" className="hero-draw" style={{ '--draw': '2600ms', '--draw-delay': '700ms' }} />
          </mask>
        </defs>
        <path d={ROUTE} mask="url(#about-route-mask)" fill="none" stroke="#e8902a" strokeWidth="3.5" strokeDasharray="2 11" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute z-20 hidden size-12 -translate-1/2 lg:block"
        style={{ left: `${ARRIVAL.x}%`, top: `${ARRIVAL.y}%` }}
      >
        <span className="hero-arrive absolute inset-0 rounded-full bg-accent/40" />
        <span className="hero-pop relative flex size-full items-center justify-center rounded-full bg-accent text-fg shadow-raised ring-4 ring-warm-band" style={{ '--pop-delay': '2400ms' }}>
          <House size={20} />
        </span>
      </span>
    </section>
  )
}
