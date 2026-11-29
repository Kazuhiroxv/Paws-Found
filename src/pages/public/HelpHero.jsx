import { useRef } from 'react'
import { Search, X } from 'lucide-react'
import helpCat from '@/assets/img-035-help-hero.webp'
import helpCatSmall from '@/assets/img-035-help-hero-sm.webp'
import { t, tList } from '@/i18n'
import { useSlashToFocus, useTypedPlaceholder } from './helpHooks'

/**
 * Help's opening: "a curious companion" (hero art-direction pass, 29 Nov 2026).
 *
 * Layers, each controlled on its own:
 *   1 environment  the warm band and a seafoam colour field behind the photo
 *   2 photograph   the Puspin (IMG-035), edge to edge on the right; she looks
 *                  left, towards the words and the search
 *   3 graphics     a dashed route from the search box up to her, drawn once,
 *                  with a marker that settles at the search end
 *   4 content      heading, lead, search, example searches, the tasks
 *   5 motion       the photo settles in, the route draws, the photo shifts a
 *                  few pixels with the pointer (mouse only); none of it with
 *                  reduced motion
 * Phones: heading, lead, search, tasks, then the photo cropped to the cat.
 */
export function HelpOpening({ query, onQuery, placeholder, resultLine, actions }) {
  const searchRef = useRef(null)
  const sceneRef = useRef(null)
  const typed = useTypedPlaceholder(t(placeholder), t('help.tryPrefix'))
  useSlashToFocus(searchRef)

  const depth = (event) => {
    if (event.pointerType !== 'mouse' || !sceneRef.current) return
    const box = sceneRef.current.getBoundingClientRect()
    sceneRef.current.style.setProperty('--px', ((event.clientX - box.left) / box.width - 0.5).toFixed(3))
    sceneRef.current.style.setProperty('--py', ((event.clientY - box.top) / box.height - 0.5).toFixed(3))
  }

  return (
    <section ref={sceneRef} onPointerMove={depth} className="help-hero relative isolate overflow-hidden bg-warm-band">
      <title>{`${t('help.title')} · Paws&Found`}</title>
      {/* Layer 1: the colour field the photograph sits against. */}
      <span aria-hidden="true" className="absolute top-[6%] right-0 bottom-0 -z-10 hidden w-[55%] rounded-tl-[4rem] bg-seafoam lg:block" />

      <div className="lg:grid lg:min-h-[35rem] lg:grid-cols-[minmax(0,1fr)_minmax(0,50%)] xl:min-h-[37rem]">
        {/* Layer 4: the words and the tools. */}
        <div className="relative z-10 flex flex-col justify-center gap-5 px-4 pt-9 pb-8 sm:px-6 lg:py-16 lg:pr-14 lg:pl-[max(2rem,calc((100vw-80rem)/2+2rem))]">
          <div className="flex max-w-xl flex-col gap-3">
            <h1 className="rise-in text-[2.6rem] leading-[1] font-extrabold tracking-[-0.03em] text-brand-deep sm:text-[3.6rem] xl:text-[4.1rem]">{t('help.title')}</h1>
            <p className="rise-in max-w-lg text-lg text-fg" style={{ '--i': 1 }}>{t('help.lead')}</p>
          </div>

          <div className="rise-in relative flex max-w-xl flex-col gap-2" style={{ '--i': 2 }}>
            {/* Layer 3: the route from the search to the cat (from lg). */}
            <svg aria-hidden="true" viewBox="0 0 300 220" fill="none" className="gaze-route pointer-events-none absolute bottom-[1.75rem] left-full hidden h-[13.75rem] w-[min(19rem,32vw)] overflow-visible lg:block">
              <defs>
                <mask id="help-gaze-mask" maskUnits="userSpaceOnUse" x="-20" y="-20" width="340" height="260">
                  <path d="M296 18C210 22 150 70 120 120S40 210 6 214" pathLength="1" stroke="#fff" strokeWidth="14" className="hero-draw" style={{ '--draw': '1500ms', '--draw-delay': '900ms' }} />
                </mask>
              </defs>
              <path d="M296 18C210 22 150 70 120 120S40 210 6 214" mask="url(#help-gaze-mask)" stroke="#e8902a" strokeWidth="3.5" strokeDasharray="2 10" strokeLinecap="round" className="gaze-path" />
              <circle cx="296" cy="18" r="6" className="hero-pop fill-accent" style={{ '--pop-delay': '700ms' }} />
            </svg>

            <label className="relative block">
              <span className="sr-only">{t('help.searchLabel')}</span>
              <Search size={20} className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-brand" aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => onQuery(event.target.value)}
                onFocus={typed.pause}
                onBlur={typed.resume}
                placeholder={typed.placeholder}
                className="h-16 w-full rounded-pill border-2 border-border-strong bg-panel pr-14 pl-14 text-[1.05rem] text-fg shadow-raised transition-[border-color,box-shadow] duration-300 placeholder:text-fg-muted focus:border-brand focus:shadow-[0_0_0_6px_rgb(21_122_120/0.15)] focus:outline-none"
              />
              {query ? (
                <button type="button" onClick={() => onQuery('')} className="absolute top-1/2 right-3 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-fg-muted hover:bg-surface-muted">
                  <X size={18} aria-hidden="true" />
                  <span className="sr-only">{t('help.clearSearch')}</span>
                </button>
              ) : (
                <kbd aria-hidden="true" className="pointer-events-none absolute top-1/2 right-5 hidden -translate-y-1/2 rounded-control border border-border-strong bg-surface px-2 py-0.5 text-xs font-bold text-fg-muted lg:block">/</kbd>
              )}
            </label>

            {/* Example searches: always visible, so the box never looks empty of purpose. */}
            <div className="flex flex-wrap items-center gap-1.5 px-1 text-sm">
              <span className="font-semibold text-fg-muted">{t('help.tryLabel')}</span>
              {tList('help.quick').map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => { onQuery(word); searchRef.current?.focus() }}
                  className="rounded-pill bg-panel/80 px-3 py-1 font-semibold text-brand-deep ring-1 ring-border transition hover:bg-panel hover:ring-brand motion-safe:hover:-translate-y-0.5"
                >
                  {word}
                </button>
              ))}
            </div>
            <p className="min-h-5 px-1 text-sm font-semibold text-fg" aria-live="polite">{resultLine}</p>
          </div>

          <div className="rise-in" style={{ '--i': 3 }}>{actions}</div>
        </div>

        {/* Layer 2: the photograph, edge to edge on the right. */}
        <div className="relative mx-4 mb-10 overflow-hidden rounded-environment sm:mx-6 lg:mx-0 lg:mt-[12%] lg:mb-0 lg:rounded-none lg:rounded-tl-[4rem] lg:ring-[6px] lg:ring-white/70">
          <img
            src={helpCat}
            srcSet={`${helpCatSmall} 800w, ${helpCat} 1600w`}
            sizes="(min-width: 64rem) 50vw, 100vw"
            width="1600"
            height="900"
            alt={t('help.heroAlt')}
            fetchPriority="high"
            className="hero-photo-in hero-depth aspect-[4/3] w-full scale-[1.04] object-cover object-[68%_40%] sm:aspect-[16/9] lg:absolute lg:inset-0 lg:aspect-auto lg:h-full"
          />
        </div>
      </div>
    </section>
  )
}
