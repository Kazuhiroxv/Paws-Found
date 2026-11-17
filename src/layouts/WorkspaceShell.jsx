import { useId, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { ArrowLeft, Bell, LogOut, Menu, Search, UsersRound, X } from 'lucide-react'
import logoLockup from '@/assets/pawsfound-logo-horizontal.webp'
import logoMark from '@/assets/pawsfound-logo-mark-v2.webp'
import { NavDropdown, NavDropdownItem } from '@/components/NavDropdown'
import { SidebarLandscape } from '@/components/Sidebar'
import { ROLES, roleLabel } from '@/constants'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'

/** The Pet Coordinator's rail (Operations Desk): deep teal, the current section a seafoam pill. */
const deskLinkClasses = ({ isActive }) =>
  cn(
    'flex min-h-11 items-center gap-2.5 rounded-pill px-3 py-2 text-[0.92rem] transition-colors focus-visible:outline-seafoam',
    isActive ? 'bg-seafoam font-bold text-brand-deep' : 'text-fg-inverted/90 hover:bg-fg-inverted/10 hover:text-fg-inverted',
  )

const linkClasses = ({ isActive }) =>
  cn(
    'flex items-center gap-2.5 rounded-control px-3 py-2 text-sm transition-colors',
    isActive
      ? 'bg-brand-soft font-semibold text-brand-hover'
      : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
  )

/**
 * The chrome around the Pet Coordinator and Administration workspaces.
 *
 * These two are tools, not pages of the community website, and they used to
 * wear the public navigation bar — which cost a whole row to Home, Explore,
 * About and Help, none of which a coordinator working a queue is reaching
 * for, and blurred the line between browsing the site and operating it.
 *
 * So the public bar comes off inside a workspace and the rail carries
 * everything instead: the brand, which workspace this is, the sections, and
 * the account controls that used to live in the top-right menu. "Back to the
 * public site" is a link rather than an assumption — leaving is deliberate.
 * The administrator has no such link, and the logo takes them to their own
 * Overview: the community pages send them back here anyway
 * (AdminStaysInWorkspace), so a link out would only bounce.
 *
 * ONE shell for both workspaces, not one each. The canvases already differ
 * (`canvas-staff` is cooler than `canvas-admin`), which is the amount of
 * difference the two should have: Paws&Found wearing a work coat, not two
 * unrelated applications. The customer dashboard deliberately does NOT use
 * this — it keeps the public bar, because somebody managing their own reports
 * is still a visitor and still wants Explore one click away.
 *
 * @param {Object} props
 * @param {string} props.label  "Staff workspace" / "Administration".
 * @param {{ to: string, label: string, icon: React.ElementType, end?: boolean }[]} props.items
 * @param {Record<string, number>} [props.counts]  Count badges keyed by link `to`.
 * @param {Object|null} props.user
 * @param {() => void} props.onSignOut
 * @param {React.ReactNode} props.children
 */
export function WorkspaceShell({ label, items, counts, user, onSignOut, children }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const menuId = useId()
  const isAdmin = user?.role === ROLES.ADMIN
  const homePath = isAdmin ? '/admin' : '/'
  // The Pet Coordinator's Operations Desk (2026-11-16): a deep-teal rail and a
  // top bar with search, notifications and the account. Administration keeps
  // the plain rail: same shell, a different coat.
  const desk = !isAdmin
  const unread = counts?.['/staff/notifications'] ?? 0

  // Choosing a section closes the drawer, on the click rather than in an
  // effect watching the path: the click is the moment the decision is made,
  // and an effect would also fire on navigations that did not come from here.
  const nav = (onNavigate, deskRail = false) => (
    <ul className={cn('flex flex-col', deskRail ? 'gap-1' : 'gap-0.5')}>
      {items.map((item) => {
        const Icon = item.icon
        const count = counts?.[item.to]

        return (
          <li key={item.to}>
            <NavLink to={item.to} end={item.end} className={deskRail ? deskLinkClasses : linkClasses} onClick={onNavigate}>
              <Icon size={deskRail ? 19 : 16} className="shrink-0" aria-hidden="true" />
              <span className={deskRail ? 'min-w-0 truncate' : 'whitespace-nowrap'}>{item.label}</span>
              {count > 0 && deskRail && (
                <span className="ml-auto flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-fg tabular-nums">
                  {/* Read as "Waiting 2 items": the word first, as in the light rail. */}
                  {item.countLabel && <span className="sr-only">{item.countLabel} </span>}
                  {count}
                  <span className="sr-only"> {t('shell.workspace.item', { count })}</span>
                </span>
              )}
              {count > 0 && !deskRail && (
                <span className="ml-auto min-w-6 rounded-pill bg-surface-muted px-2 py-0.5 text-center text-xs font-semibold text-fg tabular-nums">
                  {/* Says what is counted when the page's own figures would
                      not: "Open 25" rather than a bare 25 beside tiles that
                      read 32, 19 and 6. */}
                  {item.countLabel && (
                    <span className="font-normal text-fg-muted">{item.countLabel} </span>
                  )}
                  {count}
                  <span className="sr-only"> {t('shell.workspace.item', { count })}</span>
                </span>
              )}
            </NavLink>
          </li>
        )
      })}
    </ul>
  )

  const account = (onNavigate) => (
    <div className="flex flex-col gap-1 border-t border-border pt-3">
      {user && (
        <div className="px-3 pb-1">
          <p className="truncate text-sm font-semibold text-fg">{user.fullName}</p>
          {/* "Administrator — Moderator", "Super Administrator": which part
              of Administration this is (Correction 6). */}
          <p className="truncate text-xs text-fg-muted">{roleLabel(user)}</p>
        </div>
      )}

      {!isAdmin && (
        <Link
          to="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-control px-3 py-2 text-sm text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t('shell.workspace.backToPublic')}
        </Link>
      )}

      <button
        type="button"
        onClick={onSignOut}
        className="flex items-center gap-2.5 rounded-control px-3 py-2 text-left text-sm text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
      >
        <LogOut size={16} aria-hidden="true" />
        {t('shell.workspace.signOut')}
      </button>

      {/* English or Filipino (Correction 7): the public bar is not shown in
          a workspace, so the control comes along in the rail. */}
      <LanguageSwitcher className="mx-3 mt-1 self-start" />
    </div>
  )

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      {/* Phones and tablets: a bar with the brand and one button. The rail
          below it would otherwise push the actual work off the first screen.

          The bar and its menu stick together, and the menu lies over the page
          rather than pushing it down. It used to sit after the sticky bar in
          the page itself, so tapping the button far down a long list opened it
          at the top of the page, out of sight. */}
      <div className="sticky top-0 z-30 lg:hidden print:hidden">
      <header className={cn('flex items-center justify-between gap-3 px-4 py-2.5', desk ? 'bg-brand-deep' : 'border-b border-border bg-panel')}>
        <Link to={homePath} className="flex items-center">
          {desk ? <DeskWordmark className="text-lg" /> : <img src={logoLockup} alt="Paws&Found" className="h-8 w-auto" />}
        </Link>

        <button
          type="button"
          onClick={() => setIsMenuOpen((open) => !open)}
          aria-expanded={isMenuOpen}
          aria-controls={menuId}
          className={cn(
            'flex items-center gap-2 rounded-control border px-3 py-1.5 text-sm font-semibold',
            desk ? 'border-seafoam/40 text-fg-inverted' : 'border-border-strong text-fg',
          )}
        >
          {isMenuOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
          {label}
        </button>
      </header>

      {/* On a short phone the menu scrolls within itself rather than running
          past the bottom of the screen (the bar above it is about 3.5rem). */}
      {isMenuOpen && (
        <div
          id={menuId}
          className="absolute inset-x-0 top-full max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-b border-border bg-panel px-4 py-3 shadow-raised"
        >
          <nav aria-label={label} className="flex flex-col gap-3">
            {desk && <DeskSearch onSearched={() => setIsMenuOpen(false)} />}
            {nav(() => setIsMenuOpen(false))}
            {account(() => setIsMenuOpen(false))}
          </nav>
        </div>
      )}
      </div>

      {/* Desktop: a fixed rail. `sticky` with its own scroll, so a long queue
          scrolls under navigation that stays put. */}
      {desk ? (
        <div className="relative isolate hidden w-[17rem] shrink-0 overflow-hidden bg-brand-deep text-fg-inverted lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col print:hidden!">
          <Link to={homePath} className="flex items-center px-5 pt-6 pb-4">
            <DeskWordmark className="text-2xl" />
          </Link>

          <div className="mx-5 flex items-center gap-3 border-b border-fg-inverted/15 pb-5">
            <UsersRound size={22} className="shrink-0 text-seafoam" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-bold">{label}</p>
              <p className="text-sm text-seafoam">{t('staff.eyebrow')}</p>
            </div>
          </div>

          <nav aria-label={label} className="min-h-0 flex-1 overflow-y-auto px-3 pt-4 pb-56">
            {nav(undefined, true)}
          </nav>
          <SidebarLandscape />
        </div>
      ) : (
        <div className="hidden w-60 shrink-0 border-r border-border bg-panel lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col print:hidden!">
          <Link to={homePath} className="flex items-center border-b border-border px-4 py-4">
            <img src={logoLockup} alt="Paws&Found" className="h-9 w-auto" />
          </Link>

          <div className="px-4 pt-4 pb-2">
            <p className="text-xs font-normal tracking-wide text-fg-muted uppercase">{label}</p>
          </div>

          <nav aria-label={label} className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            {nav()}
          </nav>

          <div className="px-2 pb-3">{account()}</div>
        </div>
      )}

      <div className="min-w-0 flex-1">
        {/* The desk's top bar: search the cases, the notifications, the
            account. Desktop only; on a phone these are in the menu. */}
        {desk && (
          <header className="hidden items-center justify-end gap-3 px-8 pt-5 lg:flex print:hidden">
            <DeskSearch className="w-full max-w-sm" />
            <Link
              to="/staff/notifications"
              className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-deep text-fg-inverted hover:bg-brand-hover"
            >
              <Bell size={19} aria-hidden="true" />
              <span className="sr-only">{t('nav.notifications')}</span>
              {unread > 0 && (
                <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-accent text-xs font-bold text-fg tabular-nums">
                  {unread}
                  <span className="sr-only"> {t('staff.desk.unread')}</span>
                </span>
              )}
            </Link>
            <NavDropdown
              align="right"
              triggerClassName="flex items-center gap-2 rounded-pill py-1 pr-2 pl-1 text-sm font-semibold text-fg hover:bg-surface-muted"
              panelClassName="min-w-60"
              label={
                <>
                  <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-full bg-seafoam-strong font-bold text-brand-deep">
                    {initials(user)}
                  </span>
                  <span className="flex flex-col text-left leading-tight">
                    <span>{user?.fullName}</span>
                    <span className="text-xs font-normal text-fg-muted">{roleLabel(user)}</span>
                  </span>
                  <span className="sr-only">{t('shell.navbar.accountMenu')}</span>
                </>
              }
            >
              {(close) => (
                <>
                  <NavDropdownItem as={Link} to="/" onClick={close}>
                    <ArrowLeft size={16} aria-hidden="true" />
                    {t('shell.workspace.backToPublic')}
                  </NavDropdownItem>
                  <NavDropdownItem
                    onClick={() => {
                      close()
                      onSignOut()
                    }}
                  >
                    <LogOut size={16} aria-hidden="true" />
                    {t('shell.workspace.signOut')}
                  </NavDropdownItem>
                </>
              )}
            </NavDropdown>
            <LanguageSwitcher compact />
          </header>
        )}
        {children}
      </div>
    </div>
  )
}

/** The mark and a white wordmark: the coloured lockup disappears on deep teal. */
function DeskWordmark({ className }) {
  return (
    <span className={cn('flex items-center gap-2 font-extrabold tracking-tight text-fg-inverted', className)}>
      <img src={logoMark} alt="" className="size-9 object-contain" />
      <span>
        Paws<span className="text-accent">&amp;</span>Found
      </span>
    </span>
  )
}

function initials(user) {
  return (user?.fullName ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

/**
 * Search the cases (Operations Desk): no new search service. It opens Open
 * cases with the words applied, the same in-browser search that page has; a
 * number, or "#12", finds that report.
 */
function DeskSearch({ className, onSearched }) {
  const navigate = useNavigate()
  const [text, setText] = useState('')

  return (
    <form
      role="search"
      className={cn('relative', className)}
      onSubmit={(event) => {
        event.preventDefault()
        const query = text.trim()
        navigate(query ? `/staff/reports?q=${encodeURIComponent(query)}` : '/staff/reports')
        setText('')
        onSearched?.()
      }}
    >
      <label className="block">
        <span className="sr-only">{t('staff.desk.searchLabel')}</span>
        <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-fg-muted" aria-hidden="true" />
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t('staff.desk.searchPlaceholder')}
          className="h-11 w-full rounded-pill border border-border-strong bg-panel pr-4 pl-10 text-sm text-fg shadow-card placeholder:text-fg-muted"
        />
      </label>
    </form>
  )
}
