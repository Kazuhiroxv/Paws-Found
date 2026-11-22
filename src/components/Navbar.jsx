import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { LogOut, Menu, UserRound, X } from 'lucide-react'
import logoLockup from '@/assets/pawsfound-logo-horizontal.webp'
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
 * The first word of a name, for the header. The fixed-width trigger used to
 * carry the whole name and cut "Kyle Michael V. Austria" to "Kyle Michael
 * Aust…", which reads as a bug. The full name is one click away in the menu.
 */
const firstName = (fullName) => String(fullName ?? '').trim().split(/\s+/)[0] || t('shell.navbar.account')

/**
 * Profile is a customer page (`/dashboard/profile` is guarded for the user
 * role). Staff and administrators have their workspace link beside the menu
 * and no profile route, so they are not offered one.
 */
const PROFILE_PATH = '/dashboard/profile'

const linkClasses = ({ isActive }) =>
  cn(
    'rounded-pill px-3.5 py-2 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors',
    isActive ? 'bg-brand-soft text-brand-hover' : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
  )

/** The "Report" trigger, styled to sit level with the plain links beside it. */
const triggerClasses =
  'flex items-center gap-1 rounded-pill px-3.5 py-2 text-[0.9375rem] font-semibold whitespace-nowrap text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg'

/**
 * Top navigation.
 *
 * Four groups, in this order, because they answer four different questions:
 *
 *   1. brand              — where am I
 *   2. public navigation  — where can I go
 *   3. workspace          — where does my role work
 *   4. account and demo   — who am I, and the development role switch
 *
 * They used to sit in one row at equal weight, which read as a single mush of
 * links. The workspace is now a bordered control rather than a sixth link, the
 * account is a menu rather than a label, and the demo selector sits behind a
 * divider under a muted "Demo:" so it can never be mistaken for a real account
 * control.
 *
 * Below `xl` everything collapses behind the menu button: a signed-in
 * coordinator carries seven items plus a name plus the selector, which does not
 * fit a 1024px laptop.
 *
 * @param {Object} props
 * @param {string|null} props.role  null when signed out.
 * @param {(role: string|null) => void} props.onRoleChange
 * @param {Object|null} props.user  The signed-in account; null when signed out.
 */
/** Public links the compact (lg to xl) row leaves to the logo and "More". */
const COMPACT_HIDDEN = ['/', '/about', '/help']

export function Navbar({ role, onRoleChange, onSignOut, user }) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const reduceMotion = useReducedMotion()
  // Flat while the page is at the top; once content has scrolled underneath,
  // the header separates from it with a shadow instead of only a hairline.
  const [isScrolled, setIsScrolled] = useState(false)
  const location = useLocation()

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  const workspace = role ? WORKSPACE_BY_ROLE[role] : null

  const closeMenu = () => setIsMenuOpen(false)

  return (
    <header
      className={cn(
        // Translucent rather than solid: the canvas and its gradients drift
        // under the header as the page moves, which is most of the depth.
        // UI-1A: at the top of a page it is the warm canvas itself, with no
        // rule under it, so the header and the hero read as one place. Once
        // content scrolls underneath it lifts off: white, a hairline, a shadow.
        'sticky top-0 z-50 border-b backdrop-blur-[14px]',
        'transition-[box-shadow,border-color,background-color] duration-200',
        isScrolled ? 'border-brand/12 bg-panel/92 shadow-header' : 'border-transparent bg-surface/85',
      )}
    >
      <Container className="flex h-[4.5rem] items-center gap-6">
        {/* 1. Brand */}
        {/* The lockup rather than the mark beside typed-out text: the mark
            alone is a dog, a cat, a heart and a pin, and at the 36px a navbar
            gives it those collapse into a blob. The lockup carries its own
            wordmark, so the brand is legible at the size it actually appears.
            The alt text is the name — the image IS the name here. */}
        <Link to="/" className="mr-2 flex shrink-0 items-center">
          <img src={logoLockup} alt="Paws&Found" className="h-11 w-auto" />
        </Link>

        {/* 2. Public navigation */}
        {/* From lg (1024), not xl (UX pass, 2026-11-08): a 1366 laptop at
            125% scaling is about 1093 CSS px wide and used to get only a
            hamburger. Between lg and xl the logo stands for Home and About and
            Help fold into "More"; the full row returns at xl. */}
        <nav aria-label="Main" className="hidden items-center gap-1.5 lg:flex 2xl:gap-2.5">
          {PUBLIC_NAV.filter((item) => !COMPACT_HIDDEN.includes(item.to)).map((item) =>
            item.children ? (
              <NavDropdown
                key={item.label}
                label={item.label}
                triggerClassName={triggerClasses}
                isActive={item.children.some((child) => location.pathname === child.to)}
              >
                {(close) =>
                  item.children.map((child) => (
                    <NavDropdownItem key={child.to} as={Link} to={child.to} onClick={close}>
                      {child.label}
                    </NavDropdownItem>
                  ))
                }
              </NavDropdown>
            ) : (
              <NavLink key={item.to} to={item.to} end={item.end} className={linkClasses}>
                {item.label}
              </NavLink>
            ),
          )}
          {/* The links the compact row leaves out: on their own at xl, in "More" below it. */}
          {PUBLIC_NAV.filter((item) => COMPACT_HIDDEN.includes(item.to)).map((item) => (
            <span key={item.to} className="hidden xl:contents">
              <NavLink to={item.to} end={item.end} className={linkClasses}>
                {item.label}
              </NavLink>
            </span>
          ))}
          <div className="xl:hidden">
            <NavDropdown
              label={t('shell.navbar.more')}
              triggerClassName={triggerClasses}
              isActive={['/about', '/help'].includes(location.pathname)}
            >
              {(close) =>
                PUBLIC_NAV.filter((item) => COMPACT_HIDDEN.includes(item.to) && item.to !== '/').map((item) => (
                  <NavDropdownItem key={item.to} as={Link} to={item.to} onClick={close}>
                    {item.label}
                  </NavDropdownItem>
                ))
              }
            </NavDropdown>
          </div>
        </nav>

        {/* 3 and 4 sit together on the right, behind a divider: the public
            links answer "where can I go", these answer "who am I", and without
            a break between them the whole row reads as one list. */}
        <div className="ml-auto hidden items-center gap-3 lg:flex">
          <span className="h-7 w-px bg-border" aria-hidden="true" />
          {/* English or Filipino (Correction 7), before the account: it is a
              setting of this browser, there whether or not anybody signed in. */}
          <LanguageSwitcher compact />
          {/* 3. The role's own workspace — a destination, not a sixth link.
              A fixed width, and a fixed width on the account menu beside it, so
              "My Dashboard", "Staff Workspace" and "Administration" all start
              and end at the same place: the right side lines up identically for
              every role. While you are in it, it fills with the same pale teal
              the active public link uses. */}
          {workspace && (
            <NavLink
              to={workspace.to}
              className={({ isActive }) =>
                cn(
                  'inline-flex min-w-32 justify-center rounded-pill border px-3.5 py-1.5 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors',
                  isActive
                    ? 'border-brand-soft bg-brand-soft text-brand-hover'
                    : 'border-border-strong text-fg hover:bg-surface-muted',
                )
              }
            >
              {workspace.label}
            </NavLink>
          )}

          {/* 4. Account, then the demo control behind a divider. */}
          {user ? (
            <NavDropdown
              align="right"
              panelClassName="w-72"
              label={
                <span className="flex min-w-0 items-center gap-2">
                  <Avatar name={user.fullName} size="sm" />
                  <span className="min-w-0 truncate">{firstName(user.fullName)}</span>
                  <span className="sr-only">{t('shell.navbar.accountMenu')}</span>
                </span>
              }
              triggerClassName="flex w-40 items-center justify-between gap-1.5 rounded-pill border border-transparent px-2 py-1 text-left text-[0.9375rem] font-semibold text-fg transition-colors hover:bg-surface-muted"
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
            <Button as={Link} to="/login" size="sm" variant="secondary" className="rounded-pill! px-4">
              {t('shell.navbar.signIn')}
            </Button>
          )}

          {/* Development scaffolding. Removed from the production bundle, not
              merely hidden: it signs in without a password, which must not
              exist on a deployed site. The divider goes with it, or it would
              be left separating nothing. */}
          {import.meta.env.DEV && (
            <span className="hidden items-center gap-3 xl:flex">
              <span className="h-6 w-px bg-border" aria-hidden="true" />
              <div className="flex items-center gap-2">
                {/* Read aloud everywhere; drawn only where the row has room
                    for it (development scaffolding, see above). */}
                <span className="sr-only text-xs text-fg-muted 2xl:not-sr-only">{t('shell.navbar.demo')}</span>
                <DemoRoleSelector role={role} onRoleChange={onRoleChange} hideLabel />
              </div>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsMenuOpen((open) => !open)}
          aria-expanded={isMenuOpen}
          aria-controls="mobile-menu"
          className="ml-auto rounded-control p-2.5 text-fg hover:bg-surface-muted lg:hidden"
        >
          {isMenuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          <span className="sr-only">{isMenuOpen ? t('shell.navbar.closeMenu') : t('shell.navbar.openMenu')}</span>
        </button>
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
            {/* The Report menu flattens here: on a phone a submenu inside a
                submenu is worse than two plain links. */}
            <nav aria-label="Main" className="flex flex-col gap-0.5">
              {PUBLIC_NAV.flatMap((item) =>
                item.children
                  ? item.children.map((child) => (
                      <NavLink
                        key={child.to}
                        to={child.to}
                        className={linkClasses}
                        onClick={closeMenu}
                      >
                        {child.label}
                      </NavLink>
                    ))
                  : [
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        className={linkClasses}
                        onClick={closeMenu}
                      >
                        {item.label}
                      </NavLink>,
                    ],
              )}
            </nav>

            {workspace && (
              <NavLink
                to={workspace.to}
                onClick={closeMenu}
                className={({ isActive }) =>
                  cn(
                    'mt-3 rounded-control border px-3.5 py-2 text-center text-[0.9375rem] font-semibold',
                    isActive
                      ? 'border-brand-soft bg-brand-soft text-brand-hover'
                      : 'border-border-strong text-fg',
                  )
                }
              >
                {workspace.label}
              </NavLink>
            )}

            <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
              <LanguageSwitcher className="self-start" />
              {user ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar name={user.fullName} size="md" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-fg">
                        {user.fullName}
                      </span>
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
                <Button as={Link} to="/login" variant="secondary" onClick={closeMenu}>
                  {t('shell.navbar.signIn')}
                </Button>
              )}

              {/* Development scaffolding — see the note on the desktop copy. */}
              {import.meta.env.DEV && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-fg-muted">{t('shell.navbar.demo')}</span>
                  <DemoRoleSelector role={role} onRoleChange={onRoleChange} hideLabel />
                </div>
              )}
            </div>
          </Container>
        </m.div>
      )}
      </AnimatePresence>
    </header>
  )
}
