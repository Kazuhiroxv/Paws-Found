import { lazy, useCallback } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'

import { RootLayout } from '@/layouts/RootLayout'
import { WorkspaceLayout } from '@/layouts/WorkspaceLayout'
import { loadDashboardCounts } from '@/pages/dashboard/dashboardSummary'
import { loadAdminCounts } from '@/pages/admin/adminCounts'
import { loadStaffCounts } from '@/pages/staff/staffCounts'
import { AdminStaysInWorkspace, RequireAccess, RequireCapability } from '@/components/RequireAccess'
import { useSession } from '@/hooks/useSession'
import { CAPABILITIES, ROLES } from '@/constants'
import { ADMIN_NAV, STAFF_NAV, USER_NAV } from '@/constants/navigation'
import { userService } from '@/services'
import { t } from '@/i18n'
import { useLanguage } from '@/i18n/useLanguage'

import { HomePage } from '@/pages/public/HomePage'
import { ExplorePage } from '@/pages/public/ExplorePage'
import { PetDetailPage } from '@/pages/public/PetDetailPage'
import { PrivacyPage } from '@/pages/public/PrivacyPage'
import { DisclaimerPage } from '@/pages/public/DisclaimerPage'
import { LoginPage } from '@/pages/public/LoginPage'
import { RegisterPage } from '@/pages/public/RegisterPage'
import { VerifyEmailPage } from '@/pages/public/VerifyEmailPage'
import { ForgotPasswordPage } from '@/pages/public/ForgotPasswordPage'
import { ResetPasswordPage } from '@/pages/public/ResetPasswordPage'

// Route-level code splitting (2026-11-15). Public pages stay in the main
// bundle; the report form, each role's workspace and the Reporting Center
// arrive as one chunk apiece, only when somebody opens them. Each layout wraps
// its <Outlet /> in <Suspense>, so the navbar and sidebar stay put meanwhile.
const reportPages = () => import('@/pages/public/reportPages')
const dashboardPages = () => import('@/pages/dashboard/dashboardPages')
const staffPages = () => import('@/pages/staff/staffPages')
const adminPages = () => import('@/pages/admin/adminPages')
const page = (load, name) => lazy(() => load().then((module) => ({ default: module[name] })))

// About and Help (2026-11-29): since the bold passes they carry the pinned
// journey, the roles story and the score builder, which a visitor landing on
// Home or Explore does not need. Each arrives as its own chunk.
const AboutPage = page(() => import('@/pages/public/AboutPage'), 'AboutPage')
const HelpPage = page(() => import('@/pages/public/HelpPage'), 'HelpPage')
// The printable poster (1 Dec 2026): its own chunk, with the QR encoder.
const PosterPage = page(() => import('@/pages/public/PosterPage'), 'PosterPage')
const ReunionsPage = page(() => import('@/pages/public/ReunionsPage'), 'ReunionsPage')

const ReportLostPage = page(reportPages, 'ReportLostPage')
const ReportFoundPage = page(reportPages, 'ReportFoundPage')

const DashboardOverviewPage = page(dashboardPages, 'DashboardOverviewPage')
const MyReportsPage = page(dashboardPages, 'MyReportsPage')
const EditReportPage = page(dashboardPages, 'EditReportPage')
const MyMatchesPage = page(dashboardPages, 'MyMatchesPage')
const NotificationsPage = page(dashboardPages, 'NotificationsPage')
const ProfilePage = page(dashboardPages, 'ProfilePage')

const StaffOverviewPage = page(staffPages, 'StaffOverviewPage')
const StaffReportsPage = page(staffPages, 'StaffReportsPage')
const StaffReviewPage = page(staffPages, 'StaffReviewPage')
const StaffRevisionsPage = page(staffPages, 'StaffRevisionsPage')
const StaffReportReviewPage = page(staffPages, 'StaffReportReviewPage')
const StaffRevisionReviewPage = page(staffPages, 'StaffRevisionReviewPage')
const StaffMatchPage = page(staffPages, 'StaffMatchPage')
const StaffVerificationCasePage = page(staffPages, 'StaffVerificationCasePage')
const StaffMatchesPage = page(staffPages, 'StaffMatchesPage')
const StaffVerificationPage = page(staffPages, 'StaffVerificationPage')

const AdminOverviewPage = page(adminPages, 'AdminOverviewPage')
const AdminUsersPage = page(adminPages, 'AdminUsersPage')
const AdminReportsPage = page(adminPages, 'AdminReportsPage')
const AdminCategoriesPage = page(adminPages, 'AdminCategoriesPage')
const AdminModerationPage = page(adminPages, 'AdminModerationPage')
const AdminLogsPage = page(adminPages, 'AdminLogsPage')
const ReportingCenterPage = page(() => import('@/pages/shared/ReportingCenterPage'), 'ReportingCenterPage')

import { NotFoundPage } from '@/pages/system/NotFoundPage'
import { UnauthorizedPage } from '@/pages/system/UnauthorizedPage'

/**
 * Routes and the session.
 *
 * `user` is whoever the server says the session cookie belongs to, and `null`
 * means signed out — the state a first-time visitor arrives in. Signing in and
 * registering both hand back an account, which is all this component stores;
 * the session itself lives on the server.
 *
 * Browsing is public: anyone can read the homepage, search reports and open a
 * report. Filing a report, and every workspace, requires signing in.
 */
export default function App() {
  // The session lives on the server as a PHP session, so the app has to ask who
  // is signed in rather than remembering it in a variable — and has to keep
  // asking. The same account may be open on three devices while an
  // administrator changes it on a fourth; the API refuses those devices
  // immediately, and this is what makes their screens agree
  // (src/hooks/useSession.js).
  const { user, notice, privacyNoticeVersion, dismissNotice, refresh, setSignedInUser, signOut } = useSession()

  // English or Filipino (Correction 7). Subscribing here re-renders every
  // route when the language changes — in place, without remounting, so the
  // page, its form contents and the session all stay where they were. Not
  // part of `sessionKey` below for exactly that reason.
  useLanguage()

  /**
   * The development role selector.
   *
   * Development scaffolding: it signs in as a seeded account without asking
   * for the password, which is convenient while building and unacceptable on
   * a deployed site. `import.meta.env.DEV` is replaced with `false` when the
   * project is built, so this whole branch — and the demo password it uses —
   * is removed from the production bundle rather than merely hidden.
   */
  const changeRole = useCallback(
    async (nextRole) => {
      if (!import.meta.env.DEV) return

      if (!nextRole) {
        await signOut()
        return
      }

      const accounts = await userService.getDemoAccounts()
      const account = accounts[nextRole]
      setSignedInUser(await userService.signInAsDemoAccount(account.email))
    },
    [signOut, setSignedInUser],
  )

  const role = user?.role ?? null

  // Who the pages are rendering for. Keyed on this, every page starts again
  // when it changes — sign-out, sign-in, a suspension noticed by the re-check,
  // a role change — so nothing fetched for the last person stays on screen
  // for the next. Without it a report opened while signed in, which is a
  // public route with no guard to bounce it, kept its description, markings
  // and case history after Sign out until the page was reloaded.
  const sessionKey = user ? `${user.id}:${user.role}:${user.adminLevel ?? ''}` : 'guest'

  // Until the session check finishes, a guarded route must not decide that
  // nobody is signed in — that would bounce a signed-in user to /login on
  // every refresh.
  //
  // This used to render nothing at all, which is invisible when the answer
  // takes 40ms and a blank white page when it takes five seconds. The page
  // now says it is working, and says so to a screen reader as well.
  if (user === undefined) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-dvh items-center justify-center bg-surface"
      >
        <span className="text-sm text-fg-muted">{t('shell.loading')}</span>
      </div>
    )
  }

  return (
    // Served from a sub-folder in production, so the router is told where it
    // starts; without this every route would be matched against the wrong path.
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes key={sessionKey}>
        <Route
          element={
            <RootLayout
              role={role}
              onRoleChange={changeRole}
              onSignOut={signOut}
              user={user}
              notice={notice}
              onDismissNotice={dismissNotice}
              onPrivacyAcknowledged={refresh}
              privacyNoticeVersion={privacyNoticeVersion}
              // Every route change re-asks who is signed in, so opening a page
              // is itself a check rather than something the timer catches up
              // with a few seconds later.
              onRouteChange={refresh}
            />
          }
        >
          {/* Public. A report's own page stays open to everyone, the
              administrator included: their Moderation, Records and Overview
              link to it. The rest of the community site is not theirs. */}
          <Route path="/pet/:id" element={<PetDetailPage role={role} />} />
          <Route path="/pet/:id/poster" element={<PosterPage />} />
          <Route path="/home-again" element={<ReunionsPage />} />
          <Route
            path="/login"
            element={<LoginPage onSignedIn={setSignedInUser} onDemoSignIn={changeRole} />}
          />
          <Route path="/register" element={<RegisterPage />} />
          {/* Reached from an email, never from the navigation. They are steps
              in a flow somebody is already inside, not places to browse to. */}
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          {/* What the system is and is not, and what it records: open to
              every account, the administrator included (Correction 7), so
              "Review Privacy Notice" works from Administration too. */}
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/disclaimer" element={<DisclaimerPage />} />
          <Route element={<AdminStaysInWorkspace role={role} />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/explore" element={<ExploreRoute role={role} />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/help" element={<HelpPage />} />

            {/* Filing a report requires an account, so a report can be traced
                back to a person and followed up. Any signed-in role but the
                administrator may file. */}
            <Route
              path="/report/lost"
              element={
                <RequireAccess role={role}>
                  <ReportLostPage />
                </RequireAccess>
              }
            />
            <Route
              path="/report/found"
              element={
                <RequireAccess role={role}>
                  <ReportFoundPage />
                </RequireAccess>
              }
            />
          </Route>

          {/* Customer / User */}
          <Route
            path="/dashboard"
            element={
              <RequireAccess role={role} allowed={[ROLES.USER]}>
                <WorkspaceLayout
                  label={t('shell.workspace.myAccount')}
                  items={USER_NAV}
                  loadCounts={loadDashboardCounts}
                  mobileTabs
                />
              </RequireAccess>
            }
          >
            <Route index element={<DashboardOverviewPage />} />
            <Route path="reports" element={<MyReportsPage />} />
            <Route path="reports/:id/edit" element={<EditReportPage />} />
            <Route path="matches" element={<MyMatchesPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>

          {/* Staff / Pet Coordinator */}
          <Route
            path="/staff"
            element={
              <RequireAccess role={role} allowed={[ROLES.STAFF]}>
                <WorkspaceLayout
                  label={t('shell.workspace.staff')}
                  items={STAFF_NAV}
                  loadCounts={loadStaffCounts}
                  // Its own chrome: the public bar comes off inside a tool.
                  standalone
                  user={user}
                  onSignOut={signOut}
                />
              </RequireAccess>
            }
          >
            <Route index element={<StaffOverviewPage />} />
            <Route path="review" element={<StaffReviewPage />} />
            <Route path="review/:id" element={<StaffReportReviewPage />} />
            <Route path="revisions" element={<StaffRevisionsPage />} />
            <Route path="revisions/:id" element={<StaffRevisionReviewPage />} />
            <Route path="reports" element={<StaffReportsPage />} />
            <Route path="matches" element={<StaffMatchesPage />} />
            <Route path="matches/:id" element={<StaffMatchPage />} />
            <Route path="verification" element={<StaffVerificationPage />} />
            <Route path="verification/:id" element={<StaffVerificationCasePage />} />
            <Route path="analytics" element={<ReportingCenterPage user={user} />} />
            <Route
              path="notifications"
              element={
                <NotificationsPage
                  workspacePath="/staff"
                  workspaceLabel={t('shell.workspace.staff')}
                  // The Match Queue holds every pairing; Verification only
                  // the ones someone asked to be checked, so an open match
                  // linked there was not on the page.
                  matchPath="/staff/matches"
                />
              }
            />
          </Route>

          {/* Administrator */}
          <Route
            path="/admin"
            element={
              <RequireAccess role={role} allowed={[ROLES.ADMIN]}>
                <WorkspaceLayout
                  label={t('shell.workspace.admin')}
                  items={ADMIN_NAV}
                  loadCounts={loadAdminCounts}
                  standalone
                  user={user}
                  onSignOut={signOut}
                />
              </RequireAccess>
            }
          >
            <Route index element={<AdminOverviewPage />} />
            {/* Every level (V2 Phase 2); the Security section asks for view_security_logs. */}
            <Route path="analytics" element={<ReportingCenterPage user={user} />} />
            {/* Each section needs a capability of the administrator's level
                (Correction 6); without it the page says so instead. */}
            <Route
              path="users"
              element={
                <RequireCapability user={user} capability={CAPABILITIES.MANAGE_ACCOUNTS}>
                  <AdminUsersPage />
                </RequireCapability>
              }
            />
            <Route
              path="reports"
              element={
                <RequireCapability user={user} capability={CAPABILITIES.MODERATE_REPORTS}>
                  <AdminReportsPage />
                </RequireCapability>
              }
            />
            <Route
              path="categories"
              element={
                <RequireCapability user={user} capability={CAPABILITIES.MANAGE_REFERENCE_DATA}>
                  <AdminCategoriesPage />
                </RequireCapability>
              }
            />
            <Route
              path="moderation"
              element={
                <RequireCapability user={user} capability={CAPABILITIES.MODERATE_REPORTS}>
                  <AdminModerationPage />
                </RequireCapability>
              }
            />
            <Route
              path="logs"
              element={
                <RequireCapability user={user} capability={CAPABILITIES.VIEW_SECURITY_LOGS}>
                  <AdminLogsPage />
                </RequireCapability>
              }
            />
          </Route>

          {/* System */}
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

/**
 * Explore reads ?type, ?species, ?city, ?size and ?colour once, on arrival,
 * and never writes the address itself. A link that changes them while Explore
 * is open (the assistant's "Show the reports") is a new search: start again.
 */
function ExploreRoute(props) {
  const { search } = useLocation()
  return <ExplorePage key={search} {...props} />
}
