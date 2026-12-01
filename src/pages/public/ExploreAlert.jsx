import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BellPlus, Check } from 'lucide-react'
import { savedSearchService, userService } from '@/services'
import { errorText } from '@/i18n/apiErrors'
import { t } from '@/i18n'

/**
 * "Alert me about new reports like this" (V2, 1 Dec 2026): saves Explore's
 * current filters (lost or found, kind of animal, size, colour, city) as an
 * alert. When a Pet Coordinator later publishes a report that fits, the
 * person gets a notification, and a push if they turned alerts on.
 *
 * Shown to signed-in people only, and only when a filter an alert can use is
 * set. The saved alerts are listed, and removed, on the Notifications page.
 */
export function ExploreAlert({ filters }) {
  const [signedIn, setSignedIn] = useState(false)
  const [state, setState] = useState(null) // { kind: 'saving' | 'saved' | 'failed', detail? }
  const key = JSON.stringify([filters.reportType, filters.species, filters.size, filters.color, filters.city])

  useEffect(() => {
    let live = true
    userService.getCurrentUser().then((user) => { if (live) setSignedIn(Boolean(user)) }).catch(() => {})
    return () => { live = false }
  }, [])
  // A different search is a different alert: forget the last answer.
  const [shownFor, setShownFor] = useState(key)
  if (shownFor !== key) {
    setShownFor(key)
    setState(null)
  }

  if (!signedIn || !savedSearchService.canSave(filters)) return null

  const save = async () => {
    setState({ kind: 'saving' })
    try {
      await savedSearchService.save(filters)
      setState({ kind: 'saved' })
    } catch (caught) {
      setState({ kind: 'failed', detail: errorText(caught) })
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" aria-live="polite">
      {state?.kind === 'saved' ? (
        <p className="inline-flex flex-wrap items-center gap-1.5 text-sm font-semibold text-brand-hover">
          <Check size={16} aria-hidden="true" />
          {t('explore.alert.saved')}{' '}
          <Link to="/dashboard/notifications#alerts" className="underline underline-offset-4">{t('explore.alert.manage')}</Link>
        </p>
      ) : (
        <button
          type="button"
          onClick={save}
          disabled={state?.kind === 'saving'}
          className="inline-flex min-h-9 items-center gap-2 rounded-pill bg-accent-soft px-4 text-sm font-bold text-fg ring-1 ring-accent/40 transition-colors hover:bg-accent disabled:opacity-60"
        >
          <BellPlus size={16} aria-hidden="true" />
          {t('explore.alert.button')}
        </button>
      )}
      {state?.kind === 'failed' && <p className="text-sm text-danger">{state.detail}</p>}
    </div>
  )
}
