import { WifiOff } from 'lucide-react'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { t } from '@/i18n'

/**
 * A strip under the navigation while the device is offline (V2 Phase 4A).
 * Honest about what does not work: nothing is sent, and what is on screen may
 * be out of date. Disappears by itself when the connection comes back.
 */
export function OfflineNotice() {
  const online = useOnlineStatus()
  if (online) return null
  return (
    <div role="status" className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-fg px-4 py-2 text-center text-sm font-semibold text-white print:hidden" data-offline-notice>
      <WifiOff size={16} aria-hidden="true" />
      {t('shell.offline')}
    </div>
  )
}
