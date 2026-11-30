import { useEffect, useState } from 'react'
import { BellRing } from 'lucide-react'
import { Button } from '@/components/ui'
import { pushService, userService } from '@/services'
import { t } from '@/i18n'

/**
 * "Alerts on this device" (V2, D14), on the Notifications page: Web Push for
 * this browser, on or off. Says plainly when the browser cannot, or when the
 * permission was blocked. Not shown at all when the server has no push keys.
 * In-app notifications are the same either way.
 */
export function PushToggle() {
  const [publicKey, setPublicKey] = useState(null)
  const [state, setState] = useState('loading')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    Promise.all([userService.getPublicConfig(), pushService.getState()])
      .then(([config, current]) => {
        if (!live) return
        setPublicKey(config.pushPublicKey)
        setState(current)
      })
      .catch(() => { if (live) setState('hidden') })
    return () => { live = false }
  }, [])

  if (state === 'loading' || state === 'hidden' || !publicKey) return null

  const toggle = async () => {
    setBusy(true)
    setFailed(false)
    try {
      setState(state === 'on' ? await pushService.turnOff() : await pushService.turnOn(publicKey))
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="push-heading" className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card bg-seafoam p-4 ring-1 ring-brand/15 sm:p-5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-panel text-brand shadow-card">
        <BellRing size={18} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-60">
        <h2 id="push-heading" className="font-bold text-brand-deep">{t('notifications.push.title')}</h2>
        <p aria-live="polite" className="text-sm text-fg">
          {failed ? t('notifications.push.failed') : t(`notifications.push.${state}`)}
        </p>
      </div>
      {(state === 'on' || state === 'off') && (
        <Button variant={state === 'on' ? 'secondary' : 'primary'} size="sm" isLoading={busy} onClick={toggle}>
          {state === 'on' ? t('notifications.push.turnOff') : t('notifications.push.turnOn')}
        </Button>
      )}
    </section>
  )
}
