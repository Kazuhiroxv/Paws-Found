import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, EmptyState, LoadingSkeleton } from '@/components/ui'
import { PageHeader } from '@/components/PageHeader'
import { PushToggle } from '@/components/PushToggle'
import { SavedSearches } from '@/components/SavedSearches'
import { NOTIFICATION_TYPES } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { notificationService, petService, userService } from '@/services'
import { formatRelativeTime } from '@/utils/date'
import { cn } from '@/utils/cn'
import emptyNoNotifications from '@/assets/empty-no-notifications.webp'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'

/**
 * Importance, from the stored notification type (My Paws&Found, 2026-11-16):
 * what asks something of the reader first, then what changed a case, then the
 * routine updates. Only real types are listed; any other falls under updates.
 */
const IMPORTANCE = {
  [NOTIFICATION_TYPES.VERIFICATION_REQUESTED]: 'action',
  [NOTIFICATION_TYPES.STAFF_REVIEWED]: 'action',
  [NOTIFICATION_TYPES.MATCH_SUGGESTED]: 'important',
  [NOTIFICATION_TYPES.MATCH_CONFIRMED]: 'important',
  [NOTIFICATION_TYPES.MATCH_REJECTED]: 'important',
  [NOTIFICATION_TYPES.PET_RETURNED]: 'important',
  [NOTIFICATION_TYPES.REPORT_PUBLISHED]: 'important',
  [NOTIFICATION_TYPES.SEARCH_ALERT]: 'important',
  [NOTIFICATION_TYPES.REPORT_REJECTED]: 'important',
  [NOTIFICATION_TYPES.REPORT_REMOVED]: 'important',
  revision_approved: 'important',
  revision_rejected: 'important',
}
const GROUP_ORDER = ['action', 'important', 'updates']
/** A quiet marker per group, beside the words that carry the meaning. */
const MARKER = { action: 'bg-accent', important: 'bg-brand', updates: 'bg-border-strong' }

async function loadNotifications() {
  const user = await userService.getCurrentUser()
  const [notifications, mine] = await Promise.all([
    notificationService.getNotifications(user.id),
    // The reader's own reports, for their photographs beside the updates
    // about them (My Paws&Found). One list request; staff get theirs too.
    petService.getReportsByUser(user.id).catch(() => []),
  ])
  const photoOf = {}
  for (const report of mine) {
    const photo = report.photos?.find((item) => item.isPrimary) ?? report.photos?.[0]
    if (photo?.url) photoOf[report.id] = photo.url
  }
  return { user, notifications, photoOf }
}

/**
 * The notification centre.
 *
 * Shared by the user dashboard and the staff workspace — the list is the
 * current account's either way, so only the breadcrumb differs.
 *
 * @param {Object} props
 * @param {string} [props.workspacePath]
 * @param {string} [props.workspaceLabel]
 */
export function NotificationsPage({
  workspacePath = '/dashboard',
  workspaceLabel,
  // Where "See the match" goes. A coordinator acts on pairings in the
  // verification workspace; a user reviews them on their matches page.
  matchPath = '/dashboard/matches',
}) {
  const { data, error, isLoading, reload } = useAsync(loadNotifications)
  const [showUnreadOnly, setShowUnreadOnly] = useState(false)
  const [isBusy, setIsBusy] = useState(false)

  const header = (
    <PageHeader
      title={t('nav.notifications')}
      description={t('notifications.description')}
      breadcrumb={[
        { label: workspaceLabel ?? t('dashboard.title'), to: workspacePath },
        { label: t('nav.notifications') },
      ]}
    />
  )

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <LoadingSkeleton lines={6} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <p role="alert" className="text-sm text-danger">
          {t('notifications.failed', { message: errorText(error) })}
        </p>
      </div>
    )
  }

  const { user, notifications, photoOf } = data
  const unreadCount = notifications.filter((item) => !item.isRead).length
  const visible = showUnreadOnly ? notifications.filter((item) => !item.isRead) : notifications

  const markOne = async (id) => {
    await notificationService.markAsRead(id)
    reload()
  }

  const markAll = async () => {
    setIsBusy(true)
    try {
      await notificationService.markAllAsRead(user.id)
      reload()
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {header}
      <PushToggle />
      <SavedSearches />

      {/* Underlined tabs, like My Reports and Possible Matches. The action sits
          on the same rule, lifted clear of it. */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border">
        <div className="flex gap-1" role="tablist" aria-label={t('notifications.show')}>
          {[
            { id: 'all', label: t('notifications.all'), count: notifications.length, unreadOnly: false },
            { id: 'unread', label: t('notifications.unread'), count: unreadCount, unreadOnly: true },
          ].map((tab) => {
            const selected = showUnreadOnly === tab.unreadOnly

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setShowUnreadOnly(tab.unreadOnly)}
                className={cn(
                  '-mb-px border-b-2 px-3 py-2 text-sm transition-colors',
                  selected
                    ? 'border-brand font-semibold text-brand-hover'
                    : 'border-transparent text-fg-muted hover:text-fg',
                )}
              >
                {tab.label}
                <span className="ml-1.5 text-fg-muted tabular-nums">{tab.count}</span>
              </button>
            )
          })}
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={markAll}
          className="mb-2"
          disabled={unreadCount === 0}
          isLoading={isBusy}
        >
          {t('notifications.markAll')}
        </Button>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          illustration={emptyNoNotifications}
          title={showUnreadOnly ? t('notifications.caughtUp') : t('notifications.none')}
          description={showUnreadOnly ? t('notifications.caughtUpBody') : t('notifications.noneBody')}
        />
      ) : (
        // Grouped by importance (My Paws&Found): what needs action, what
        // changed a case, then updates; newest first inside each.
        <div className="flex flex-col gap-8">
          {groupByImportance(visible).map((group) => (
            <section key={group.key} aria-labelledby={`group-${group.key}`} className="flex flex-col gap-2">
              <h2 id={`group-${group.key}`} className={cn('flex items-center gap-2 text-lg font-bold tracking-tight', group.key === 'action' ? 'text-lost' : 'text-fg')}>
                {t(`notifications.priority.${group.key}`)}
                <span className="text-sm font-semibold text-fg-muted tabular-nums">{group.items.length}</span>
              </h2>

              <ul className={cn('flex flex-col divide-y divide-border overflow-hidden rounded-[1.25rem] bg-panel ring-1', group.key === 'action' ? 'ring-accent/40' : 'ring-black/5')}>
                {group.items.map((notification) => {
                  const unread = !notification.isRead
                  // Following one of its links is reading it: the same
                  // mark-as-read request the button sends, fired as you go.
                  const readOnFollow = unread ? () => markOne(notification.id) : undefined
                  const date = (
                    <time
                      dateTime={notification.createdAt}
                      className="text-sm whitespace-nowrap text-fg-muted"
                    >
                      {formatRelativeTime(notification.createdAt)}
                    </time>
                  )

                  return (
                    <li
                      key={notification.id}
                      // Unread: a thin teal bar and the faintest tint, a
                      // stronger title and the New badge. Read: plain white.
                      className={cn(
                        'relative flex gap-3 p-4 sm:gap-4',
                        unread &&
                          'bg-brand-soft/20 before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-brand',
                      )}
                    >
                      {photoOf[notification.reportId] ? (
                        <span aria-hidden="true" className="relative shrink-0">
                          <img src={photoOf[notification.reportId]} alt="" loading="lazy" className="size-14 rounded-[0.9rem] object-cover object-[50%_35%] sm:size-16" />
                          <span className={cn('absolute -top-1 -left-1 size-3.5 rounded-full ring-2 ring-panel', MARKER[group.key])} />
                        </span>
                      ) : (
                        <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center sm:size-16">
                          <span className={cn('size-3 rounded-full', MARKER[group.key])} />
                        </span>
                      )}

                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          {/* The notification's own words, written by the
                              server in English when it happened and stored
                              that way (Correction 7): marked as English, so a
                              screen reader reading the Filipino page says
                              them right. */}
                          <h3 lang="en" className={cn('text-fg', unread ? 'font-semibold' : 'font-semibold')}>
                            {notification.title}
                          </h3>
                          {unread && (
                            <span className="rounded-pill bg-brand px-2 py-0.5 text-xs font-semibold text-fg-inverted">
                              {t('notifications.new')}
                            </span>
                          )}
                          {/* Beside the title from `sm` up; on a phone it
                              gets its own line under the message. */}
                          <span className="ml-auto hidden sm:inline">{date}</span>
                        </div>

                        {notification.body && (
                          <p lang="en" className="text-sm text-fg-muted">{notification.body}</p>
                        )}

                        <span className="sm:hidden">{date}</span>

                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                          {notification.reportId && (
                            <Link
                              to={`/pet/${notification.reportId}`}
                              onClick={readOnFollow}
                              className="py-1 text-sm font-semibold text-brand hover:underline"
                            >
                              {t('map.viewReport')}
                              <span className="sr-only">: {notification.title}</span>
                            </Link>
                          )}
                          {notification.matchId && (
                            <Link
                              to={`${matchPath}#match-${notification.matchId}`}
                              onClick={readOnFollow}
                              className="py-1 text-sm font-semibold text-brand hover:underline"
                            >
                              {t('notifications.seeMatch')}
                              <span className="sr-only">: {notification.title}</span>
                            </Link>
                          )}
                          {unread && (
                            <button
                              type="button"
                              onClick={() => markOne(notification.id)}
                              className="py-1 text-sm text-fg-muted hover:text-fg hover:underline"
                            >
                              {t('notifications.markRead')}
                              <span className="sr-only">: {notification.title}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

/** Split the list by importance, keeping newest first; empty groups dropped. */
function groupByImportance(notifications) {
  const groups = GROUP_ORDER.map((key) => ({ key, items: [] }))
  for (const notification of notifications) {
    const key = IMPORTANCE[notification.type] ?? 'updates'
    groups[GROUP_ORDER.indexOf(key)].items.push(notification)
  }
  return groups.filter((group) => group.items.length > 0)
}
