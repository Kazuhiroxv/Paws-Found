import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { BellRing, Trash2 } from 'lucide-react'
import { useAsync } from '@/hooks/useAsync'
import { savedSearchService } from '@/services'
import { t } from '@/i18n'

/**
 * "Your alerts" on the Notifications page (V2, 1 Dec 2026): the saved
 * searches a newly published report is checked against, each removable.
 * Saved from Explore ("Alert me about new reports like this").
 */
export function SavedSearches() {
  const load = useCallback(() => savedSearchService.list(), [])
  const { data, reload } = useAsync(load)
  const [removing, setRemoving] = useState(null)
  if (!data) return null

  const remove = async (id) => {
    setRemoving(id)
    try {
      await savedSearchService.remove(id)
      reload()
    } finally {
      setRemoving(null)
    }
  }

  return (
    <section id="alerts" aria-labelledby="alerts-heading" className="scroll-mt-28 rounded-card bg-panel p-4 ring-1 ring-border sm:p-5">
      <h2 id="alerts-heading" className="flex items-center gap-2 font-bold text-brand-deep">
        <BellRing size={18} aria-hidden="true" />
        {t('notifications.alerts.title')}
      </h2>
      {data.length === 0 ? (
        <p className="mt-1 text-sm text-fg">
          {t('notifications.alerts.empty')}{' '}
          <Link to="/explore" className="font-semibold text-brand-hover underline underline-offset-4">{t('notifications.alerts.explore')}</Link>
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-fg-muted">{t('notifications.alerts.lead', { count: data.length, max: 5 })}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {data.map((search) => (
              <li key={search.id} className="inline-flex items-center gap-1 rounded-pill bg-seafoam py-1 pr-1 pl-3.5 text-sm font-semibold text-brand-deep">
                {search.label}
                <button
                  type="button"
                  onClick={() => remove(search.id)}
                  disabled={removing === search.id}
                  aria-label={t('notifications.alerts.remove', { label: search.label })}
                  className="inline-flex size-7 items-center justify-center rounded-full text-brand-deep hover:bg-brand hover:text-fg-inverted disabled:opacity-50"
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
