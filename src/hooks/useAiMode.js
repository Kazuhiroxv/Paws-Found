import { useEffect, useState } from 'react'
import { userService } from '@/services'

let cached = null

/**
 * The server's AI mode ('live', 'test' or 'off'), asked once per page load.
 * 'off' until the answer comes, and if it never does: AI help is extra, so
 * the page never waits for it or offers it by mistake.
 */
export function useAiMode() {
  const [mode, setMode] = useState(cached ?? 'off')
  useEffect(() => {
    if (cached) return undefined
    let live = true
    userService.getPublicConfig()
      .then((config) => { cached = config.aiMode; if (live) setMode(config.aiMode) })
      .catch(() => {})
    return () => { live = false }
  }, [])
  return mode
}
