import { useEffect, useState } from 'react'
import { userService } from '@/services'

let cached = null
let cachedProvider = null

/** The live AI service's name ("Google Gemini"), once useAiMode has heard from the server; else null. */
export function aiProviderName() {
  return cachedProvider
}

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
      .then((config) => { cached = config.aiMode; cachedProvider = config.aiProvider; if (live) setMode(config.aiMode) })
      .catch(() => {})
    return () => { live = false }
  }, [])
  return mode
}
