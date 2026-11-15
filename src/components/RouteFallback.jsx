import { LoadingSkeleton } from '@/components/ui'
import { t } from '@/i18n'

/**
 * What a lazily loaded page shows for the moment its code is on the way
 * (route-level code splitting, 2026-11-15). It sits inside the layout, so the
 * navbar, the workspace sidebar and the footer stay where they are; the
 * minimum height stops the footer jumping up and back down.
 */
export function RouteFallback() {
  return (
    <div className="flex min-h-[60vh] flex-col gap-4 py-2" aria-busy="true">
      <span className="sr-only" role="status">
        {t('common.loading')}
      </span>
      <LoadingSkeleton className="h-9 w-64 max-w-full rounded-control" />
      <LoadingSkeleton className="h-4 w-96 max-w-full" />
      <LoadingSkeleton className="mt-4 h-40 w-full rounded-card" />
    </div>
  )
}
