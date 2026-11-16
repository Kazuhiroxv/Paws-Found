import { useEffect, useRef, useState } from 'react'
import { Maximize2 } from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { PhotoLightbox } from '@/components/PhotoLightbox'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'

/**
 * The report's photographs: the page's picture (Report Detail, 2026-11-16).
 *
 * From 640px: one large framed photograph, the whole frame never cropped (a
 * blurred copy of itself fills the sides), and any further photographs as a
 * small offset stack over its lower edge; choosing one makes it the large
 * one. Below 640px: a swipeable strip, one photo per screen with the next
 * peeking in, and "1 of 2" read out as it changes. Either way the
 * photograph opens full screen. With one photo there is no count and no
 * stack: the photo is simply shown.
 *
 * The first photo is the page's likely largest paint, so it alone is
 * fetched at high priority; the rest load lazily (Modern Web Guidance:
 * optimize-image-priority). The count follows the strip with an
 * IntersectionObserver, which works everywhere, rather than the newer
 * scroll-snap events (scroll-snap-state-sync).
 */
export function CaseGallery({ photos, petLabel }) {
  const ordered = [...photos].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
  const [activeIndex, setActiveIndex] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [stripIndex, setStripIndex] = useState(0)
  const stripRef = useRef(null)
  const many = ordered.length > 1
  const altFor = (photo) => photo?.alt ?? t('detail.noPhotoAbout', { name: petLabel })
  const active = ordered[activeIndex]

  // Follow which photo of the phone strip is showing.
  useEffect(() => {
    const strip = stripRef.current
    if (!strip || !many || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setStripIndex(Number(entry.target.dataset.index))
        }
      },
      { root: strip, threshold: 0.6 },
    )
    strip.querySelectorAll('[data-index]').forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [many, ordered.length])

  const open = (index) => {
    setActiveIndex(index)
    setIsFullscreen(true)
  }

  return (
    <div>
      {/* Phone: a swipeable strip. */}
      <div className="sm:hidden">
        <ul
          ref={stripRef}
          className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
          aria-label={many ? t('detail.photos') : undefined}
        >
          {(ordered.length ? ordered : [null]).map((photo, index) => (
            <li
              key={photo?.id ?? 'none'}
              data-index={index}
              className={cn('shrink-0 snap-center', many ? 'w-[calc(100%-2rem)]' : 'w-full')}
            >
              <button type="button" onClick={() => open(index)} className="block w-full cursor-zoom-in">
                <Frame photo={photo} alt={altFor(photo)} priority={index === 0} />
                <span className="sr-only">{t('matching.viewFullPhoto')}</span>
              </button>
            </li>
          ))}
        </ul>
        {many && (
          <p className="mt-2 text-sm font-semibold text-fg-muted" aria-live="polite">
            {t('detail.photoCount', { number: stripIndex + 1, total: ordered.length })}
          </p>
        )}
      </div>

      {/* From 640px: one large photograph, the others stacked over its edge. */}
      <div className="group/photo relative hidden sm:block">
        <button type="button" onClick={() => setIsFullscreen(true)} className="block w-full cursor-zoom-in">
          <Frame photo={active} alt={altFor(active)} priority={activeIndex === 0} large />
          <span className="sr-only">{t('matching.viewFullPhoto')}</span>
        </button>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-5 right-5 flex size-10 items-center justify-center rounded-full bg-panel/85 text-fg shadow-card transition-colors group-hover/photo:bg-panel"
        >
          <Maximize2 size={17} />
        </span>

        {many && (
          <ul className="absolute right-6 -bottom-8 flex gap-3" aria-label={t('detail.photos')}>
            {ordered.map((photo, index) => (
              <li key={photo.id}>
                <button
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-current={index === activeIndex ? 'true' : undefined}
                  className={cn(
                    'block overflow-hidden rounded-card bg-panel p-1 shadow-raised transition-transform',
                    index === activeIndex ? 'ring-3 ring-brand' : 'motion-safe:hover:-translate-y-0.5',
                  )}
                >
                  <img src={photo.url ?? photoPlaceholder} alt="" loading="lazy" decoding="async" className="size-16 rounded-[0.7rem] object-cover lg:size-20" />
                  <span className="sr-only">{t('detail.showPhoto', { number: index + 1 })}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <PhotoLightbox
        isOpen={isFullscreen}
        onClose={() => setIsFullscreen(false)}
        src={active?.url ?? photoPlaceholder}
        alt={altFor(active)}
        index={activeIndex}
        total={ordered.length}
        onStep={(step) => setActiveIndex((current) => (current + step + ordered.length) % ordered.length)}
      />
    </div>
  )
}

/**
 * One photograph in its ivory frame: the whole photo (contained), on a
 * blurred copy of itself so the sides are never empty bars.
 */
function Frame({ photo, alt, priority, large = false }) {
  return (
    <span className={cn('block bg-panel shadow-raised ring-1 ring-black/5', large ? 'rounded-[1.75rem] p-2.5' : 'rounded-[1.5rem] p-2')}>
      <span className={cn('relative block aspect-4/3 overflow-hidden bg-surface-muted', large ? 'rounded-[1.3rem]' : 'rounded-[1.1rem]')}>
        {photo?.url && (
          // Same URL as the photo in front, and first in the markup, so it
          // carries the same priority: otherwise it starts the shared request
          // at low priority.
          <img
            src={photo.url}
            alt=""
            aria-hidden="true"
            fetchPriority={priority ? 'high' : undefined}
            loading={priority ? undefined : 'lazy'}
            decoding="async"
            className="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-2xl"
          />
        )}
        <img
          src={photo?.url ?? photoPlaceholder}
          alt={alt}
          fetchPriority={priority ? 'high' : undefined}
          loading={priority ? undefined : 'lazy'}
          decoding="async"
          className="relative size-full object-contain"
        />
      </span>
    </span>
  )
}
