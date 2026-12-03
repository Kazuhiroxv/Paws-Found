import { useCallback, useState } from 'react'
import { MessageSquareText } from 'lucide-react'
import { Button } from '@/components/ui'
import { useAsync } from '@/hooks/useAsync'
import { smsService } from '@/services'
import { formatRelativeTime } from '@/utils/date'
import { errorText } from '@/i18n/apiErrors'
import { t } from '@/i18n'

/**
 * Text messages (V2, D16), on Profile: turn SMS alerts on or off, see which
 * number they go to (last four digits only), and read the last texts.
 *
 * No SMS provider is configured (no-payment rule), so every text is
 * simulated: stored, shown here, and plainly marked as not actually sent.
 * The words are what a real text would say.
 */
export function SmsAlerts() {
  const load = useCallback(() => smsService.get(), [])
  const { data, reload } = useAsync(load)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  if (!data) return null

  const toggle = async () => {
    setBusy(true)
    setProblem(null)
    try {
      await smsService.setEnabled(!data.enabled)
      reload()
    } catch (caught) {
      setProblem(errorText(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="sms-heading" className="flex flex-col gap-4 rounded-card bg-panel p-5 ring-1 ring-border sm:p-6">
      <div className="flex flex-wrap items-start gap-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-seafoam text-brand">
          <MessageSquareText size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <h2 id="sms-heading" className="font-bold text-brand-deep">{t('profile.sms.title')}</h2>
          <p className="text-sm text-fg">{t('profile.sms.lead')}</p>
          <p className="mt-1 text-sm font-semibold text-fg" aria-live="polite">
            {data.enabled
              ? t('profile.sms.on', { last4: data.to_last4 ?? '????' })
              : data.to_last4 ? t('profile.sms.off', { last4: data.to_last4 }) : t('profile.sms.noNumber')}
          </p>
        </div>
        <Button variant={data.enabled ? 'secondary' : 'primary'} size="sm" isLoading={busy} onClick={toggle} disabled={!data.enabled && !data.to_last4}>
          {data.enabled ? t('profile.sms.turnOff') : t('profile.sms.turnOn')}
        </Button>
      </div>
      {problem && <p role="alert" className="text-sm text-danger">{problem}</p>}

      {data.provider === 'android' ? (
        <div className="rounded-control bg-seafoam p-3.5 text-sm ring-1 ring-brand/20">
          <p className="font-bold text-fg">{t('profile.sms.androidTitle')}</p>
          <p className="text-fg">{t('profile.sms.androidBody')}</p>
        </div>
      ) : (
        <div className="rounded-control bg-warm-band p-3.5 text-sm ring-1 ring-accent/30">
          <p className="font-bold text-fg">{t('profile.sms.simulatedTitle')}</p>
          <p className="text-fg">{t('profile.sms.simulatedBody')}</p>
        </div>
      )}

      {data.messages.length > 0 && (
        <div>
          <h3 className="text-sm font-bold text-fg-muted">{t('profile.sms.recent')}</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {data.messages.map((message, index) => (
              <li key={index} className="flex flex-col gap-0.5 rounded-control bg-surface px-3.5 py-2.5 ring-1 ring-border">
                <span className="text-sm text-fg">{message.body}</span>
                <span className="text-xs text-fg-muted">
                  {t('profile.sms.to', { last4: message.to_last4 })} · {formatRelativeTime(message.created_at)} · {message.status === 'simulated' ? t('profile.sms.notSent') : t(`profile.sms.status.${message.status}`)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
