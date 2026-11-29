import { useEffect, useState } from 'react'
import { motionAllowed } from '@/hooks/useMotion'
import { tList } from '@/i18n'

/**
 * The search placeholder types out real example questions, one after
 * another, while the box is empty and unfocused. With reduced motion (or
 * while someone is typing) it is the plain placeholder.
 */
export function useTypedPlaceholder(fallback, prefix = '') {
  const examples = tList('help.examples')
  const [text, setText] = useState('')
  const [paused, setPaused] = useState(false)
  const animate = motionAllowed() && !paused && examples.length > 0

  useEffect(() => {
    if (!animate) return undefined
    let example = 0
    let chars = 0
    let deleting = false
    let timer = 0
    const tick = () => {
      const full = examples[example]
      chars += deleting ? -1 : 1
      setText(full.slice(0, chars))
      let wait = deleting ? 28 : 55
      if (!deleting && chars >= full.length) {
        deleting = true
        wait = 1800
      } else if (deleting && chars <= 0) {
        deleting = false
        example = (example + 1) % examples.length
        wait = 350
      }
      timer = window.setTimeout(tick, wait)
    }
    timer = window.setTimeout(tick, 900)
    return () => window.clearTimeout(timer)
    // examples is a fresh array each render; the language is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate, examples.join('|')])

  return { placeholder: animate ? `${prefix}${text}` : fallback, pause: () => setPaused(true), resume: () => setPaused(false) }
}

/** "/" anywhere on the page (outside a field) focuses the help search. */
export function useSlashToFocus(ref) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return
      event.preventDefault()
      ref.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ref])
}
