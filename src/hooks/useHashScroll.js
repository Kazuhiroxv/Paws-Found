import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/** Scroll to the section a link named (#safety, from the footer), once it exists. */
export function useHashScroll() {
  const { hash } = useLocation()
  useEffect(() => {
    if (!hash) return
    const target = document.getElementById(decodeURIComponent(hash.slice(1)))
    if (!target) return
    target.scrollIntoView({ block: 'start' })
    target.focus({ preventScroll: true })
  }, [hash])
}

