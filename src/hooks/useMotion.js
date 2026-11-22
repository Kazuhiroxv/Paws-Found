import { useEffect, useState } from 'react'

/**
 * The public pages' shared motion (Home, Help, About — 2026-11-21).
 *
 * One vocabulary, all of it off under prefers-reduced-motion:
 *   data-reveal     a section rises into place the first time it scrolls in
 *   .soft-enter     a piece inside it follows, staggered by --i
 *   .route-draw     a route draws itself as its section arrives
 *   .route-stop     a stop on that route appears as the line reaches it
 *   .rise-in        first-screen content settles in on load (never hidden)
 *   .image-settle   a hero photograph eases in from a slight zoom
 *   .depth-scroll   a photograph drifts a few pixels as it passes (CSS
 *                   scroll-driven animation; where unsupported it is still)
 * The CSS is in index.css; these hooks only flip the attributes.
 */
export const motionAllowed = () =>
  typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Sections rise into place once, the first time they scroll into view. Only
 * sections that start below the fold are held back, so the first screen never
 * flashes; keyboard focus entering a section shows it at once, without a fade.
 */
export function useRevealOnce(rootRef) {
  useEffect(() => {
    const root = rootRef.current
    if (!root || !motionAllowed() || !('IntersectionObserver' in window)) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.dataset.reveal = 'shown'
          observer.unobserve(entry.target)
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.06 },
    )

    for (const element of root.querySelectorAll('[data-reveal]')) {
      if (element.getBoundingClientRect().top < window.innerHeight) continue
      element.dataset.reveal = 'pending'
      observer.observe(element)
    }

    const showFocused = (event) => {
      const section = event.target.closest('[data-reveal]')
      if (!section || 'instant' in section.dataset) return
      section.dataset.instant = ''
      section.dataset.reveal = 'shown'
      observer.unobserve(section)
    }
    root.addEventListener('focusin', showFocused)

    return () => {
      observer.disconnect()
      root.removeEventListener('focusin', showFocused)
    }
  }, [rootRef])
}

/**
 * Which of these sections is being read: the last one whose top has passed
 * the reading line under the sticky bars. For an in-page topic rail.
 */
export function useScrollSpy(ids, offset = 180) {
  const [active, setActive] = useState(null)
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      let current = null
      for (const id of ids) {
        const element = document.getElementById(id)
        if (element && element.getBoundingClientRect().top <= offset) current = id
      }
      setActive(current)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [ids, offset])
  return active
}
