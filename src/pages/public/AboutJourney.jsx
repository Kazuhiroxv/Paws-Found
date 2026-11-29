import { useEffect, useRef, useState } from 'react'
import { ArrowRight, BadgeCheck, House, MapPin, PawPrint } from 'lucide-react'
import lostPhoto from '@/assets/pet-001-milo-1.jpg'
import foundPhoto from '@/assets/pet-002-dog.jpg'
import reunionHome from '@/assets/img-015-reunion-home.jpg'
import { motionAllowed } from '@/hooks/useMotion'
import { cn } from '@/utils/cn'
import { t, tList } from '@/i18n'

/**
 * About: the journey home as a horizontal story (bold pass, 29 Nov 2026).
 *
 * On a laptop the section pins under the header and vertical scrolling moves
 * the four chapters sideways, like turning pages; a route across the top
 * fills as you go and a paw travels it. Each chapter pairs its photograph with
 * a small picture of that stage (a report card, an approval stamp, a possible
 * match, a pet home). Phones, tablets and reduced motion get the same
 * chapters as a plain vertical list. The chapters are an ordered list either
 * way, so a screen reader reads them in order.
 */
const CHAPTERS = [
  { id: 'report', photos: [lostPhoto] },
  { id: 'review', photos: [foundPhoto] },
  { id: 'compare', photos: [lostPhoto, foundPhoto] },
  { id: 'home', photos: [reunionHome] },
]
const WIDE = '(min-width: 64rem)'
const HEADER = 72

function usePinned() {
  const read = () => typeof window !== 'undefined' && motionAllowed() && window.matchMedia(WIDE).matches
  const [pinned, setPinned] = useState(read)
  useEffect(() => {
    const query = window.matchMedia(WIDE)
    const change = () => setPinned(read())
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  return pinned
}

/** How far through the pinned section the reader is (0..1), and how far the track must travel. */
function useScrollTrack(pinned, sectionRef, trackRef) {
  const [state, setState] = useState({ progress: 0, distance: 0 })
  useEffect(() => {
    if (!pinned) return undefined
    let frame = 0
    const update = () => {
      frame = 0
      const section = sectionRef.current
      const track = trackRef.current
      if (!section || !track) return
      const total = section.offsetHeight - (window.innerHeight - HEADER)
      const progress = Math.min(1, Math.max(0, (HEADER - section.getBoundingClientRect().top) / total))
      // scrollWidth leaves out a flex row's trailing padding, so it is added back.
      setState({ progress, distance: Math.max(0, track.scrollWidth - window.innerWidth + window.innerWidth * 0.06) })
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [pinned, sectionRef, trackRef])
  return state
}

export function JourneyStory() {
  const pinned = usePinned()
  const sectionRef = useRef(null)
  const trackRef = useRef(null)
  const { progress, distance } = useScrollTrack(pinned, sectionRef, trackRef)
  const active = pinned ? Math.min(CHAPTERS.length - 1, Math.round(progress * (CHAPTERS.length - 1))) : -1

  return (
    <section
      ref={sectionRef}
      id="journey"
      tabIndex={-1}
      aria-labelledby="journey-heading"
      className="relative scroll-mt-24 bg-seafoam outline-none"
      style={pinned ? { height: `${CHAPTERS.length * 85 + 20}vh` } : undefined}
    >
      <div
        className={cn(pinned ? 'sticky flex flex-col overflow-hidden' : 'py-12 sm:py-16')}
        style={pinned ? { top: HEADER, height: `calc(100vh - ${HEADER}px)` } : undefined}
      >
        <div className="mx-auto w-full max-w-[88rem] px-4 sm:px-6 lg:px-8" style={pinned ? { paddingTop: '2rem' } : undefined}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 id="journey-heading" className="text-[2rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.7rem]">
                {t('about.journeyTitle')}
              </h2>
              <p className="mt-1 text-lg text-fg">{t('about.journeyLead')}</p>
            </div>
            {pinned && (
              <p aria-hidden="true" className={cn('flex items-center gap-2 text-sm font-bold text-brand-hover transition-opacity duration-500', progress > 0.05 && 'opacity-0')}>
                {t('about.journeyArt.scroll')}
                <ArrowRight size={16} className="animate-pulse" />
              </p>
            )}
          </div>

          {/* The route: four stops that light up as the story moves on. */}
          {pinned && (
            <div aria-hidden="true" className="relative mt-6 h-10">
              <span className="absolute top-1/2 right-[6%] left-[6%] h-1 -translate-y-1/2 rounded-pill bg-white/70" />
              <span className="absolute top-1/2 left-[6%] h-1 -translate-y-1/2 rounded-pill bg-accent" style={{ width: `${progress * 88}%` }} />
              <span
                className="absolute top-1/2 flex size-9 -translate-1/2 items-center justify-center rounded-full bg-accent text-fg shadow-raised ring-4 ring-seafoam"
                style={{ left: `${6 + progress * 88}%` }}
              >
                <PawPrint size={18} />
              </span>
              {CHAPTERS.map((chapter, index) => (
                <span
                  key={chapter.id}
                  className={cn(
                    'absolute top-1/2 flex -translate-1/2 items-center gap-2 transition-opacity duration-300',
                    index <= active ? 'opacity-100' : 'opacity-50',
                  )}
                  style={{ left: `${6 + (index / (CHAPTERS.length - 1)) * 88}%` }}
                >
                  <span className={cn('size-3.5 rounded-full ring-4 ring-seafoam', index <= active ? 'bg-brand-deep' : 'bg-white')} />
                </span>
              ))}
            </div>
          )}
        </div>

        <ol
          ref={trackRef}
          className={cn(
            pinned
              ? 'flex flex-1 items-center gap-10 px-[6vw] will-change-transform'
              : 'relative mx-auto mt-10 flex w-full max-w-[88rem] flex-col gap-10 px-4 sm:px-6 lg:px-8',
          )}
          style={pinned ? { transform: `translateX(${-progress * distance}px)` } : undefined}
        >
          {!pinned && <span aria-hidden="true" className="absolute top-4 bottom-4 left-[2.15rem] w-0 border-l-[3px] border-dashed border-accent sm:left-[2.65rem] lg:left-[3.15rem]" />}
          {CHAPTERS.map((chapter, index) => (
            <Chapter key={chapter.id} chapter={chapter} index={index} pinned={pinned} current={index === active} />
          ))}
        </ol>
      </div>
    </section>
  )
}

function Chapter({ chapter, index, pinned, current }) {
  const { id, photos } = chapter
  const last = index === CHAPTERS.length - 1
  return (
    <li
      className={cn(
        'relative',
        pinned
          ? cn('grid w-[min(82vw,68rem)] shrink-0 grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-center gap-10 transition duration-500', current ? 'scale-100 opacity-100' : 'scale-[0.94] opacity-45')
          : 'grid gap-5 pl-12 sm:pl-14 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-8',
      )}
    >
      {!pinned && (
        <span aria-hidden="true" className="absolute top-0 left-0 z-10 flex size-10 items-center justify-center rounded-full bg-accent font-extrabold text-fg ring-4 ring-seafoam sm:size-11">
          {last ? <House size={18} /> : index + 1}
        </span>
      )}

      {/* The photograph, with the stage's own small picture pinned to it. */}
      <div className="relative">
        <div className={cn('flex items-start gap-3', photos.length > 1 && 'gap-4')}>
          {photos.map((photo, i) => (
            <div key={i} className={cn('min-w-0 flex-1 overflow-hidden rounded-environment shadow-raised ring-4 ring-white', photos.length > 1 && i === 1 && 'mt-10')}>
              <img
                src={photo}
                alt={i === 0 ? t(`about.journey.${id}Alt`) : ''}
                loading="lazy"
                className={cn('w-full object-cover object-[50%_40%]', photos.length > 1 ? 'aspect-[4/5]' : pinned ? 'aspect-[4/3] max-h-[52vh]' : 'aspect-[4/3]')}
              />
            </div>
          ))}
        </div>
        <Artifact id={id} />
      </div>

      <div className="flex flex-col gap-3">
        <span
          aria-hidden="true"
          className={cn('text-[7rem] leading-none font-extrabold tracking-tighter text-transparent [-webkit-text-stroke:2px_var(--color-accent)]', !pinned && 'hidden')}
        >
          {String(index + 1).padStart(2, '0')}
        </span>
        <p className="text-sm font-bold text-brand-hover">{t(`about.journey.${id}Who`)}</p>
        <h3 className="text-[2rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.6rem]">
          <span className="sr-only">{index + 1}. </span>
          {t(`about.journey.${id}`)}
        </h3>
        <p className="max-w-md text-lg leading-relaxed text-fg">{t(`about.journey.${id}Body`)}</p>
      </div>
    </li>
  )
}

/** A small picture of the stage, overlapping the photograph's corner. */
function Artifact({ id }) {
  const base = 'absolute z-10 rounded-card bg-panel p-3 shadow-raised ring-1 ring-black/5'
  if (id === 'report') {
    return (
      <div aria-hidden="true" className={cn(base, '-bottom-6 -right-3 flex w-52 flex-col gap-2 sm:-right-6')}>
        <span className="self-start rounded-pill bg-lost-soft px-2.5 py-0.5 text-xs font-extrabold text-lost">{t('about.journeyArt.lost')}</span>
        {tList('about.journeyArt.reportLines').map((line, i) => (
          <span key={line} className="flex items-center gap-2 text-sm font-semibold text-fg">
            {i === 1 ? <MapPin size={14} className="text-brand" /> : <span className="size-1.5 rounded-full bg-brand" />}
            {line}
          </span>
        ))}
      </div>
    )
  }
  if (id === 'review') {
    return (
      <div aria-hidden="true" className="absolute -right-2 -bottom-5 z-10 rotate-[-8deg] rounded-control border-4 border-found bg-panel/95 px-4 py-2 shadow-raised sm:-right-5">
        <span className="flex items-center gap-2 text-xl font-extrabold tracking-wide text-found uppercase">
          <BadgeCheck size={22} />
          {t('about.journeyArt.approved')}
        </span>
        <span className="block text-center text-xs font-semibold text-fg-muted">{t('about.journeyArt.reviewNote')}</span>
      </div>
    )
  }
  if (id === 'compare') {
    return (
      <div aria-hidden="true" className={cn(base, 'top-1/2 left-1/2 flex -translate-1/2 flex-col items-center gap-0.5 px-5')}>
        <span className="text-3xl font-extrabold text-brand-deep tabular-nums">85<span className="text-sm text-fg-muted"> / 100</span></span>
        <span className="rounded-pill bg-accent-soft px-2.5 py-0.5 text-xs font-extrabold text-lost">{t('about.journeyArt.match')}</span>
        <span className="text-[0.7rem] font-semibold text-fg-muted">{t('about.journeyArt.example')}</span>
      </div>
    )
  }
  return (
    <div aria-hidden="true" className={cn(base, '-bottom-5 -left-3 flex items-center gap-5 pl-4 sm:-left-6')}>
      <span className="relative flex size-11 items-center justify-center">
        <span className="arrival-pulse absolute inset-0 rounded-full bg-accent" />
        <span className="relative flex size-full items-center justify-center rounded-full bg-accent text-fg"><House size={20} /></span>
      </span>
      <span>
        <span className="block font-extrabold text-brand-deep">{t('about.journeyArt.returned')}</span>
        <span className="block text-xs font-semibold text-fg-muted">{t('about.journeyArt.returnedNote')}</span>
      </span>
    </div>
  )
}
