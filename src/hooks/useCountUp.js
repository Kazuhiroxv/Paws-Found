import { useEffect, useRef, useState } from 'react'
import { motionAllowed } from './useMotion'

/**
 * A number that counts up from 0 to `target` the first time its element comes
 * into view (ease-out, about 1.4 s). With reduced motion, or before the
 * target is known, it shows the target at once. Returns [ref, value].
 */
export function useCountUp(target, duration = 1400) {
  const ref = useRef(null)
  const [value, setValue] = useState(0)

  useEffect(() => {
    if (target == null) return undefined
    if (!motionAllowed()) return undefined
    const element = ref.current
    let frame = 0
    const run = () => {
      const start = performance.now()
      const step = (now) => {
        const progress = Math.min(1, (now - start) / duration)
        setValue(Math.round(target * (1 - (1 - progress) ** 3)))
        if (progress < 1) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect()
        run()
      }
    }, { threshold: 0.4 })
    if (element) observer.observe(element)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [target, duration])

  return [ref, motionAllowed() ? value : target]
}
