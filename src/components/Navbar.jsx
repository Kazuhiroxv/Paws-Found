import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { ArrowRight, CircleHelp, LayoutDashboard, LogOut, Menu, Plus, UserRound, X } from 'lucide-react'
import logoLockup from '@/assets/pawsfound-logo-horizontal.webp'
import dogFace from '@/assets/img-031-hero-dog.webp'
import catFace from '@/assets/img-031-hero-cat.webp'
import { Button, Container } from '@/components/ui'
import { Avatar } from './Avatar'
import { DemoRoleSelector } from './DemoRoleSelector'
import { NavDropdown, NavDropdownItem } from './NavDropdown'
import { ROLES } from '@/constants'
import { PUBLIC_NAV, WORKSPACE_BY_ROLE } from '@/constants/navigation'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'
import { LanguageSwitcher } from './LanguageSwitcher'

/**
 * Navigation V2 (29 Nov 2026, from Kyle and Elara's reference sheet).
 *
 * Three zones, each with one job:
 *
 *   brand          the logo, larger
 *   where to go    Home, Explore, About, Help, with one seafoam marker that
 *                  slides to the current page
 *   what to do     the amber "Report a pet" action (a small panel: lost,
 *                  found, and a link to the reporting guidance), then the
 *                  language, the role's workspace and the account, or Sign in
 *                  and Get started for a guest
 *
 * The development role switch is no longer in the header: it is a separate
 * "Demo" control pinned to the corner of the screen, and like before it is
 * compiled out of production builds entirely (import.meta.env.DEV). It only
 * signs in seeded demo accounts; the server still checks every role.
 *
 * Phones: logo, the amber + (the same two reports), and the menu.
 */

const firstName = (fullName) => String(fullName ?? '').trim().split(/\s+/)[0] || t('shell.navbar.account')

/** Profile is a customer page; staff and administrators are not offered one. */
const PROFILE_PATH = '/dashboard/profile'

const PAGES = PUBLIC_NAV.filter((item) => !item.children)
const REPORTS = PUBLIC_NAV.find((item) => item.children)?.children ?? []

const linkClasses = ({ isActive }) =>
  cn(
    'relative z-10 rounded-pill px-4 py-2 text-[0.95rem] font-semibold whitespace-nowrap transition-colors duration-200',
    isActive ? 'text-brand-deep' : 'text-fg-muted hover:text-brand-deep',
  )

/** The seafoam marker that slides under the current page's link. */
function useActiveMarker(navRef, pathname) {
  const [marker, setMarker] = useState(null)
  useLayoutEffect(() => {
    const measure = () => {
      const active = navRef.current?.querySelector('a[aria-current="page"]')
      setMarker(active ? { x: active.offsetLeft, w: active.offsetWidth } : null)
    }
    measure()
    window.addEventListener('resize', measure)
    document.fonts?.ready.then(measure)
    return () => window.removeEventListener('resize', measure)
  }, [navRef, pathname])
  return marker
}

/** The panel behind "Report a pet": two reports with a face each, then guidance. */
function ReportPanel({ close, onPick }) {
  return (
    <div className="w-[22rem] p-1.5">
      <p className="px-3 pt-2 pb-1 text-xs font-bold text-fg-muted">{t('shell.navbar.reportPanel')}</p>
      {REPORTS.map((item, index) => (
        <Link
          key={item.to}
          to={item.to}
          onClick={() => { close(); onPick?.() }}
          className="group flex items-center gap-3 rounded-card px-3 py-2.5 transition-colors hover:bg-seafoam focus-visible:bg-seafoam focus-visible:outline-none"
        >
          <span className={cn('flex size-12 shrink-0 items-end justify-center overflow-hidden rounded-full', index === 0 ? 'bg-accent-soft' : 'bg-brand-soft')}>
            <img src={index === 0 ? dogFace : catFace} alt="" className="h-11 w-auto object-contain transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-fg">{item.label}</span>
            <span className="block text-sm text-fg-muted">{t(index === 0 ? 'shell.navbar.lostHint' : 'shell.navbar.foundHint')}</span>
          </span>
          <ArrowRight size={16} aria-hidden="true" className="text-brand transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none" />
        </Link>
      ))}
      <Link
        to="/help#reporting"
        onClick={() => { close(); onPick?.() }}
        className="mt-1 flex items-center gap-2 border-t border-border px-3 pt-3 pb-2 text-sm font-semibold text-brand-hover hover:underline"
      >
        <CircleHelp size={15} aria-hidden="true" />
        {t('shell.navbar.reportGuide')}
      </Link>
    </div>
  )
}

export function Navbar({ role, onRoleChange, onSignOut, user }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const reduceMotion = useReducedMotion()
  const [isScrolled, setIsScrolled] = useState(false)
  const location = useLocation()
  const navRef = useRef(null)
  const marker = useActiveMarker(navRef, location.pathname)

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  const workspace = role ? WORKSPACE_BY_ROLE[role] : null
  const closeMenu = () => setIsMenuOpen(false)
  const reportActive = REPORTS.some((item) => location.pathname === item.to)

  const reportTrigger = (compact) =>
    cn(
      'flex items-center gap-1.5 rounded-pill bg-accent font-bold text-fg shadow-card transition duration-200 hover:bg-accent-hover hover:shadow-raised motion-safe:active:scale-[0.97]',
      compact ? 'size-11 justify-center' : 'h-11 px-5 text-[0.95rem]',
      reportActive && 'ring-2 ring-brand-deep/30',
    )

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-50 border-b backdrop-blur-[14px] transition-[box-shadow,border-color,background-color] duration-200',
          isScrolled ? 'border-brand/12 bg-panel/94 shadow-header' : 'border-transparent bg-surface/85',
        )}
      >
        <Container className="flex h-14 items-center gap-4 lg:h-[4.75rem] xl:gap-6">
          {/* Zone 1: brand */}
          <Link to="/" className="flex shrink-0 items-center">
            <img src={logoLockup} alt="Paws&Found" className="h-10 w-auto lg:h-12" />
          </Link>

          {/* Zone 2: where to go */}
          <nav ref={navRef} aria-label="Main" className="relative hidden items-center lg:ml-2 lg:flex xl:ml-6">
            <span
              aria-hidden="true"
              className="absolute top-1/2 left-0 h-10 rounded-pill bg-seafoam transition-[transform,width,opacity] duration-300 ease-out motion-reduce:transition-none"
              style={{ width: marker?.w ?? 0, transform: `translate(${marker?.x ?? 0}px, -50%)`, opacity: marker ? 1 : 0 }}
            />
            {PAGES.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={linkClasses}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: what to do */}
          <div className="ml-auto hidden items-center gap-2.5 lg:flex xl:gap-3">
            <NavDropdown
              align="right"
              showChevron
              panelClassName="nav-panel p-0"
              triggerClassName={reportTrigger(false)}
              label={
                <span className="flex items-center gap-1.5">
                  <Plus size={18} strokeWidth={2.6} aria-hidden="true" />
                  {t('shell.navbar.reportPet')}
                </span>
              }
            >
              {(close) => <ReportPanel close={close} />}
            </NavDropdown>

            <LanguageSwitcher compact className="rounded-pill border-transparent bg-transparent hover:bg-surface-muted" />

            {workspace && (
              <NavLink
                to={workspace.to}
                className={({ isActive }) =>
                  cn(
                    'hidden items-center gap-1.5 rounded-pill px-3.5 py-2 text-[0.95rem] font-semibold whitespace-nowrap transition-colors xl:inline-flex',
                    isActive ? 'bg-seafoam text-brand-deep' : 'text-fg hover:bg-surface-muted',
                  )
                }
              >
                <LayoutDashboard size={16} aria-hidden="true" />
                {workspace.label}
              </NavLink>
            )}

            {user ? (
              <NavDropdown
                align="right"
                panelClassName="nav-panel w-72"
                label={
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar name={user.fullName} size="sm" />
                    <span className="hidden max-w-[7rem] min-w-0 truncate xl:inline">{firstName(user.fullName)}</span>
                    <span className="sr-only">{t('shell.navbar.accountMenu')}</span>
                  </span>
                }
                triggerClassName="flex items-center gap-1.5 rounded-pill border border-border bg-panel py-1 pr-2.5 pl-1 text-[0.95rem] font-semibold text-fg transition-colors hover:border-border-strong"
              >
                {(close) => (
                  <>
                    <div className="flex items-center gap-3 px-3 pt-2 pb-3">
                      <Avatar name={user.fullName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold break-words text-fg">{user.fullName}</p>
                        <p className="text-xs break-all text-fg-muted">{user.email}</p>
                      </div>
                    </div>
                    <div className="mb-1.5 border-t border-border" />
                    {workspace && (
                      <NavDropdownItem as={Link} to={workspace.to} onClick={close} className="xl:hidden">
                        <LayoutDashboard size={15} aria-hidden="true" />
                        {workspace.label}
                      </NavDropdownItem>
                    )}
                    {role === ROLES.USER && (
                      <NavDropdownItem as={Link} to={PROFILE_PATH} onClick={close}>
                        <UserRound size={15} aria-hidden="true" />
                        {t('shell.navbar.profileSecurity')}
                      </NavDropdownItem>
                    )}
                    <NavDropdownItem
                      as="button"
                      type="button"
                      onClick={() => {
                        close()
                        onSignOut()
                      }}
                    >
                      <LogOut size={15} aria-hidden="true" />
                      {t('shell.navbar.signOut')}
                    </NavDropdownItem>
                  </>
                )}
              </NavDropdown>
            ) : (
              <>
                <Link to="/login" className="rounded-pill border border-border-strong bg-panel px-4 py-2 text-[0.95rem] font-semibold text-fg transition-colors hover:border-brand hover:text-brand-deep">
                  {t('shell.navbar.signIn')}
                </Link>
                <Link to="/register" className="hidden rounded-pill bg-brand-deep px-4 py-2 text-[0.95rem] font-semibold text-fg-inverted transition-colors hover:bg-brand-hover xl:inline-block">
                  {t('shell.navbar.getStarted')}
                </Link>
              </>
            )}
          </div>

          {/* Phones and tablets: the report action stays in reach. */}
          <div className="ml-auto flex items-center gap-2 lg:hidden">
            <NavDropdown
              align="right"
              showChevron={false}
              panelClassName="nav-panel p-0 max-w-[calc(100vw-2rem)]"
              triggerClassName={reportTrigger(true)}
              label={
                <>
                  <Plus size={20} strokeWidth={2.6} aria-hidden="true" />
                  <span className="sr-only">{t('shell.navbar.reportPet')}</span>
                </>
              }
            >
              {(close) => <ReportPanel close={close} />}
            </NavDropdown>
            <button
              type="button"
              onClick={() => setIsMenuOpen((open) => !open)}
              aria-expanded={isMenuOpen}
              aria-controls="mobile-menu"
              className="flex size-11 items-center justify-center rounded-pill text-fg hover:bg-surface-muted"
            >
              {isMenuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
              <span className="sr-only">{isMenuOpen ? t('shell.navbar.closeMenu') : t('shell.navbar.openMenu')}</span>
            </button>
          </div>
        </Container>

        <AnimatePresence initial={false}>
          {isMenuOpen && (
            <m.div
              id="mobile-menu"
              key="mobile-menu"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={reduceMotion ? { duration: 0 } : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-border bg-panel lg:hidden"
            >
              <Container className="flex flex-col py-4">
                <nav aria-label="Main" className="flex flex-col gap-0.5">
                  {PAGES.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={closeMenu}
                      className={({ isActive }) =>
                        cn('rounded-pill px-4 py-2.5 text-[0.95rem] font-semibold', isActive ? 'bg-seafoam text-brand-deep' : 'text-fg hover:bg-surface-muted')
                      }
                    >
                      {item.label}
                    </NavLink>
                  ))}
                </nav>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  {REPORTS.map((item, index) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={closeMenu}
                      className={cn('flex items-center justify-center gap-1.5 rounded-pill px-3 py-2.5 text-sm font-bold', index === 0 ? 'bg-accent text-fg' : 'bg-brand-deep text-fg-inverted')}
                    >
                      <Plus size={15} aria-hidden="true" />
                      {item.label}
                    </NavLink>
                  ))}
                </div>

                {workspace && (
                  <NavLink
                    to={workspace.to}
                    onClick={closeMenu}
                    className={({ isActive }) =>
                      cn(
                        'mt-3 flex items-center justify-center gap-1.5 rounded-pill border px-3.5 py-2 text-[0.95rem] font-semibold',
                        isActive ? 'border-seafoam bg-seafoam text-brand-deep' : 'border-border-strong text-fg',
                      )
                    }
                  >
                    <LayoutDashboard size={16} aria-hidden="true" />
                    {workspace.label}
                  </NavLink>
                )}

                <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
                  <LanguageSwitcher className="self-start rounded-pill" />
                  {user ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-3">
                        <Avatar name={user.fullName} size="md" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-fg">{user.fullName}</span>
                          <span className="block truncate text-xs text-fg-muted">{user.email}</span>
                        </span>
                      </span>
                      {role === ROLES.USER && (
                        <Link
                          to={PROFILE_PATH}
                          onClick={closeMenu}
                          className="inline-flex items-center gap-1.5 rounded-control px-2 py-1.5 text-sm font-semibold text-brand hover:bg-surface-muted"
                        >
                          <UserRound size={14} aria-hidden="true" />
                          {t('shell.navbar.profile')}
                        </Link>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          closeMenu()
                          onSignOut()
                        }}
                      >
                        <LogOut size={14} aria-hidden="true" />
                        {t('shell.navbar.signOut')}
                      </Button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <Button as={Link} to="/login" variant="secondary" onClick={closeMenu} className="rounded-pill!">
                        {t('shell.navbar.signIn')}
                      </Button>
                      <Button as={Link} to="/register" onClick={closeMenu} className="rounded-pill!">
                        {t('shell.navbar.getStarted')}
                      </Button>
                    </div>
                  )}
                </div>
              </Container>
            </m.div>
          )}
        </AnimatePresence>
      </header>

      {/* Development scaffolding, outside the product navigation and compiled
          out of production builds. It switches between seeded demo accounts;
          the server enforces every role regardless. */}
      {import.meta.env.DEV && (
        <aside aria-label={t('shell.navbar.demoControls')} className="fixed bottom-3 left-3 z-[60] flex items-center gap-2 rounded-pill border border-dashed border-border-strong bg-panel/95 py-1 pr-1 pl-3 text-xs shadow-raised backdrop-blur-sm">
          <span className="font-bold text-fg-muted">{t('shell.navbar.demo')}</span>
          <DemoRoleSelector role={role} onRoleChange={onRoleChange} hideLabel />
        </aside>
      )}
    </>
  )
}
