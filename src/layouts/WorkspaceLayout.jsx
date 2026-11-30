import { useCallback } from 'react'
import { Suspense } from 'react'
import { RouteFallback } from '@/components/RouteFallback'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Sidebar } from '@/components/Sidebar'
import { Container } from '@/components/ui'
import { useAsync } from '@/hooks/useAsync'
import { can } from '@/utils/permissions'
import { cn } from '@/utils/cn'
import { WorkspaceShell } from './WorkspaceShell'
import { t } from '@/i18n'

/**
 * Sidebar + content shell shared by the three workspaces: the user dashboard,
 * the staff workspace and the administration area.
 *
 * One layout serves all three because they differ only in which links the
 * sidebar shows — three near-identical layout files would be exactly the
 * duplication docs/ui-inventory.md warns about.
 *
 * Two shapes, though, and the difference is deliberate:
 *
 *   * `standalone` — Pet Coordinator and Administration. Their own chrome,
 *     with the public navigation bar removed (see WorkspaceShell). These are
 *     tools, and the row of public links was costing space and blurring the
 *     boundary between browsing the site and operating it.
 *
 *   * the default — the customer dashboard, which stays inside the public bar.
 *     Somebody managing their own reports is still a visitor: they will want
 *     Explore in one click, and giving them an operator's console would be a
 *     colder room than they need to be in.
 *
 * @param {Object} props
 * @param {string} props.label  Workspace name, used to label the sidebar nav.
 * @param {Array} props.items   Sidebar links; see constants/navigation.js.
 * @param {() => Promise<Record<string, number>>} [props.loadCounts]  Fetches
 *   the sidebar's count badges. Re-read whenever the person moves to another
 *   section, so a count that changed on one page is right on the next.
 * @param {boolean} [props.standalone]  Render the workspace's own chrome.
 * @param {Object|null} [props.user]       Required when `standalone`.
 * @param {() => void} [props.onSignOut]   Required when `standalone`.
 */
export function WorkspaceLayout({ label, items, loadCounts, standalone = false, user, onSignOut, mobileTabs = false }) {
  const { pathname, state } = useLocation()
  // Which desk this is, for the header band's colour (index.css, "Desk headers").
  const tone = pathname.startsWith('/staff') ? 'staff' : pathname.startsWith('/admin') ? 'admin' : 'customer'
  const navigate = useNavigate()

  // As in RootLayout: home first, then the session, so the workspace is not
  // remembered as the way back for whoever signs in next.
  const signOutToHome = useCallback(async () => {
    navigate('/', { replace: true })
    await onSignOut?.()
  }, [navigate, onSignOut])

  const readCounts = useCallback(
    () => (loadCounts ? loadCounts(pathname) : Promise.resolve(null)),
    [loadCounts, pathname],
  )
  const { data: counts } = useAsync(readCounts)

  // Only the sections this account may open (Correction 6): a link names the
  // capability it needs, and an administrator's level decides which they have.
  const visibleItems = items.filter((item) => !item.capability || can(user, item.capability))

  if (standalone) {
    return (
      <WorkspaceShell
        label={label}
        items={visibleItems}
        counts={counts}
        user={user}
        onSignOut={signOutToHome}
      >
        <Container className="py-8">
          {/* Once, on arrival from the sign-in page: a privileged account keeps
              one session, so signing in here ended any other. "Any" because
              the server cannot tell whether another one was open. */}
          {state?.sessionNotice && (
            <p role="status" className="mb-6 rounded-control border border-brand/20 bg-brand-soft px-4 py-3 text-sm text-fg">
              {t('shell.workspace.signedInHere')}
            </p>
          )}
          {/* The pages read the signed-in account from here
              (useWorkspaceUser) to decide which actions to offer. */}
          <div data-desk={tone}>
            <Suspense fallback={<RouteFallback />}>
              <Outlet context={{ user }} />
            </Suspense>
          </div>
        </Container>
      </WorkspaceShell>
    )
  }

  return (
    <Container className={cn('relative isolate flex flex-col gap-6 lg:flex-row', mobileTabs ? 'max-w-[92rem]! lg:gap-8' : 'lg:gap-10')}>
      {/* My Paws&Found (2026-11-16): hills behind the top of the customer's
          canvas, as in the mockup. Decorative. */}
      {mobileTabs && (
        <svg aria-hidden="true" viewBox="0 0 900 220" preserveAspectRatio="none" className="pointer-events-none absolute -top-8 right-0 -z-10 hidden h-52 w-[62%] lg:block">
          <path d="M120 0C220 60 330 90 470 78S700 30 900 70V0Z" className="fill-seafoam" />
          <path d="M380 0C470 40 560 52 680 44S840 20 900 30V0Z" className="fill-seafoam-strong/70" />
          <path d="M200 120C330 150 470 140 600 112S800 90 900 110" fill="none" className="stroke-accent/50" strokeWidth="2" strokeDasharray="4 8" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      <Sidebar label={label} items={visibleItems} counts={counts} mobileTabs={mobileTabs} />

      <div className="min-w-0 flex-1" data-desk={tone}>
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
      </div>
    </Container>
  )
}
