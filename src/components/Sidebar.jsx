import { useId, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'

const linkClasses = ({ isActive }) =>
  cn(
    'flex items-center gap-2 rounded-control px-3 py-2 text-sm transition-colors',
    isActive
      ? 'bg-brand-soft font-semibold text-brand-hover'
      : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
  )

/**
 * Workspace navigation for the dashboard, staff and admin areas.
 *
 * No panel — the links sit on the page ground with a hairline divider, and
 * only the current destination gets the pale-teal surface. (A tall white
 * panel around five links read as an empty, unfinished box.) Below `lg` it
 * becomes one compact "section" menu instead of a stack of links above the
 * content.
 *
 * @param {Object} props
 * @param {string} props.label  Names the nav for screen readers, e.g. "My Account".
 * @param {{ to: string, label: string, icon: React.ElementType, end?: boolean }[]} props.items
 * @param {Record<string, number>} [props.counts]  Small count badges, keyed by
 *   link `to`. Only real, non-zero counts are shown.
 * @param {boolean} [props.mobileTabs]  Below `lg`, every section as one row
 *   of links that scrolls sideways (the customer area, My Paws&Found
 *   2026-11-16) instead of the one-line menu. For short lists only.
 */
export function Sidebar({ label, items, counts, mobileTabs = false }) {
  const { pathname } = useLocation()
  const [isOpen, setIsOpen] = useState(false)
  const menuId = useId()

  // The section being shown, for the compact menu's button. An `end` link only
  // matches exactly; the others also own their child routes (an edit page sits
  // under My Reports).
  const current =
    items.find((item) =>
      item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`),
    ) ?? items[0]
  const CurrentIcon = current.icon

  // The customer's desk (My Paws&Found) uses the deep-teal panel from the
  // mockup: light text, a seafoam pill for where you are, amber counts.
  const deep = mobileTabs
  const deepClasses = ({ isActive }) =>
    cn(
      'flex min-h-11 items-center gap-3 rounded-pill px-4 py-2.5 text-[0.95rem] transition-colors',
      isActive ? 'bg-seafoam font-bold text-brand-deep' : 'text-fg-inverted/90 hover:bg-fg-inverted/10 hover:text-fg-inverted',
    )

  const links = (onNavigate) =>
    items.map((item) => {
      const Icon = item.icon
      const count = counts?.[item.to]

      return (
        <li key={item.to}>
          <NavLink to={item.to} end={item.end} className={deep && !onNavigate ? deepClasses : linkClasses} onClick={onNavigate}>
            <Icon size={deep ? 19 : 16} className="shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{item.label}</span>
            {count > 0 && (deep && !onNavigate ? <DeepCount count={count} /> : <CountBadge count={count} />)}
          </NavLink>
        </li>
      )
    })

  return (
    <nav
      aria-label={label}
      className={cn(
        'min-w-0 lg:shrink-0',
        deep
          ? 'lg:isolate lg:sticky lg:top-24 lg:w-60 lg:self-start lg:overflow-hidden lg:rounded-[1.75rem] lg:min-h-[calc(100dvh-8rem)] lg:bg-brand-deep lg:px-3 lg:pt-5 lg:pb-56 lg:shadow-raised'
          : 'lg:w-56 lg:border-r lg:border-border lg:pr-5',
      )}
    >
      {deep && <SidebarLandscape />}
      {/* Phones and tablets: one line that names where you are, and opens the
          other four. */}
      {mobileTabs && (
        <ul className="relative -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:hidden">
          {items.map((item) => {
            const count = counts?.[item.to]
            return (
              <li key={item.to} className="shrink-0">
                <NavLink
                  to={item.to}
                  end={item.end}
                  onFocus={(event) => event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center gap-1.5 rounded-pill px-4 text-sm whitespace-nowrap ring-1 transition-colors',
                      isActive ? 'bg-brand-hover font-semibold text-fg-inverted ring-brand-hover' : 'bg-panel text-fg ring-border-strong',
                    )
                  }
                >
                  {item.label}
                  {count > 0 && (
                    <span className="min-w-5 rounded-pill bg-accent px-1.5 text-center text-xs font-bold text-fg tabular-nums">
                      {count}
                      <span className="sr-only"> {t('shell.workspace.item', { count })}</span>
                    </span>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
      )}
      <div className={cn('lg:hidden', mobileTabs && 'hidden')}>
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-expanded={isOpen}
          aria-controls={menuId}
          className="flex w-full items-center justify-between gap-3 rounded-control border border-border-strong bg-panel px-3.5 py-2.5 text-sm font-semibold text-fg"
        >
          <span className="flex items-center gap-2">
            <CurrentIcon size={16} className="text-brand" aria-hidden="true" />
            <span className="sr-only">{t('shell.workspace.section', { label })}</span>
            {current.label}
          </span>
          <ChevronDown
            size={15}
            aria-hidden="true"
            className={cn('shrink-0 text-fg-muted transition-transform', isOpen && 'rotate-180')}
          />
        </button>

        {isOpen && (
          <ul
            id={menuId}
            className="mt-2 flex flex-col gap-0.5 rounded-card border border-border bg-panel p-1.5 shadow-raised"
          >
            {links(() => setIsOpen(false))}
          </ul>
        )}
      </div>

      <ul className={cn('hidden flex-col lg:flex', deep ? 'gap-1.5' : 'gap-0.5')}>{links()}</ul>
    </nav>
  )
}

function DeepCount({ count }) {
  return (
    <span className="ml-auto flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-fg tabular-nums">
      {count}
      <span className="sr-only"> {t('shell.workspace.item', { count })}</span>
    </span>
  )
}

/** The deep-teal panel's foot: hills, a low sun and a dotted path. Decorative. */
export function SidebarLandscape() {
  return (
    <svg aria-hidden="true" viewBox="0 0 256 220" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 hidden h-52 w-full lg:block">
      <circle cx="120" cy="150" r="46" className="fill-accent/70" />
      <path d="M0 150C50 120 110 128 160 150S230 160 256 140V220H0Z" className="fill-brand/70" />
      <path d="M0 180C70 160 140 170 200 186S240 192 256 184V220H0Z" className="fill-brand-hover" />
      <path d="M20 205C70 190 120 196 170 180S230 168 250 150" fill="none" className="stroke-seafoam/50" strokeWidth="2" strokeDasharray="3 7" strokeLinecap="round" />
    </svg>
  )
}

function CountBadge({ count }) {
  return (
    <span className="ml-auto min-w-6 rounded-pill bg-surface-muted px-2 py-0.5 text-center text-xs font-semibold text-fg tabular-nums">
      {count}
      <span className="sr-only"> {t('shell.workspace.item', { count })}</span>
    </span>
  )
}
