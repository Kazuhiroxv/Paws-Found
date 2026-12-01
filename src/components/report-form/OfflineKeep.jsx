import { useEffect, useState } from 'react'
import { HardDriveDownload, History, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui'
import { userService } from '@/services'
import { discardOffline, keepOffline, loadOffline } from '@/utils/offlineDraft'
import { formatRelativeTime } from '@/utils/date'
import { t } from '@/i18n'

/**
 * A new report and no connection (V2, 1 Dec 2026; utils/offlineDraft.js).
 *
 *   offline   "Keep on this device": the form, photographs included, is kept
 *             in this browser for this account
 *   online    if a kept report is waiting: Continue it, or Discard
 *
 * Nothing is sent by itself: once continued, the person sends it as any
 * report, and the kept copy is deleted then (ReportForm).
 *
 * @param {Object} props
 * @param {string} props.reportType
 * @param {Object} props.values        The form as it is now.
 * @param {boolean} props.online
 * @param {(values: Object) => void} props.onRestore
 */
export function OfflineKeep({ reportType, values, online, onRestore }) {
  // The signed-in account, read here once (online, as the form opens) rather
  // than in ReportForm: its arrival re-renders only this, never the whole form
  // mid-step (that moved focus in the 820 px wizard test, SB-820a).
  const [userId, setUserId] = useState(null)
  useEffect(() => {
    let live = true
    userService.getCurrentUser().then((user) => { if (live) setUserId(user?.id ?? null) }).catch(() => {})
    return () => { live = false }
  }, [])
  const [kept, setKept] = useState(null)
  const [state, setState] = useState(null) // 'keeping' | 'kept' | 'failed'

  // Look for a kept report once there is an account and a connection.
  useEffect(() => {
    if (!userId || !online) return undefined
    let live = true
    loadOffline(userId, reportType).then((found) => { if (live) setKept(found) })
    return () => { live = false }
  }, [userId, reportType, online])

  if (!userId) return null

  if (!online) {
    const keep = async () => {
      setState('keeping')
      try {
        await keepOffline(userId, reportType, values)
        setState('kept')
      } catch {
        setState('failed')
      }
    }
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2" aria-live="polite">
        <Button variant="secondary" size="sm" onClick={keep} isLoading={state === 'keeping'}>
          <HardDriveDownload size={16} aria-hidden="true" />
          {t('reportForm.offlineKeep.keep')}
        </Button>
        <span className="text-sm text-fg">
          {state === 'kept' ? t('reportForm.offlineKeep.kept') : state === 'failed' ? t('reportForm.offlineKeep.failed') : t('reportForm.offlineKeep.hint')}
        </span>
      </div>
    )
  }

  if (!kept) return null

  const discard = async () => {
    await discardOffline(userId, reportType)
    setKept(null)
  }
  return (
    <section aria-labelledby="kept-heading" className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-card bg-warm-band p-4 ring-1 ring-accent/30 sm:p-5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-panel text-lost shadow-card">
        <History size={18} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <h2 id="kept-heading" className="font-bold text-fg">{t('reportForm.offlineKeep.waitingTitle')}</h2>
        <p className="text-sm text-fg">
          {t('reportForm.offlineKeep.waitingBody', { when: formatRelativeTime(kept.savedAt), count: kept.values.photos.length })}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => { onRestore(kept.values); setKept(null) }}>{t('reportForm.offlineKeep.continue')}</Button>
        <Button size="sm" variant="ghost" onClick={discard}>
          <Trash2 size={15} aria-hidden="true" />
          {t('reportForm.offlineKeep.discard')}
        </Button>
      </div>
    </section>
  )
}
