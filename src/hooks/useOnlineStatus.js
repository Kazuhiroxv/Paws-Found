import { useEffect, useState } from 'react'

/**
 * Whether the browser says it is online (V2 Phase 4A). "Online" only means a
 * network is there; a request can still fail, and the pages handle that as
 * before. "Offline" is certain, so it is used to stop actions that cannot work.
 */
export function useOnlineStatus() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])
  return online
}
