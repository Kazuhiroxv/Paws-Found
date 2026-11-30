import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { cn } from '@/utils/cn'
import queueClear from '@/assets/empty-queue-clear.webp'

/**
 * The one page header of the Staff workbenches (Operations Desk, 2026-11-16).
 *
 *   ← back to the queue           (a workbench only)
 *   Title                         the task, in plain words
 *   One line of workload          only figures the data really has
 *   Controls                      search, filters or the page's own action
 *
 * No icon tile and no role line in capitals: the rail already says whose
 * workspace this is. It also sets the browser tab title, like PageHeader.
 *
 * @param {Object} props
 * @param {string} props.title
 * @param {React.ReactNode} [props.workload]
 * @param {{ to: string, label: string }} [props.back]
 * @param {React.ReactNode} [props.children]  Controls, under the workload line.
 */
export function StaffHeader({ title, workload, back, children }) {
  return (
    <header className="desk-head flex flex-col gap-3">
      <title>{`${title} · Paws&Found`}</title>
      {back && (
        <Link to={back.to} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-brand-hover hover:underline">
          <ArrowLeft size={15} aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-1">
        <h1 className="text-[2rem] leading-tight font-extrabold tracking-[-0.02em] text-balance text-brand-deep sm:text-[2.5rem]">
          {title}
        </h1>
        {workload && (
          <p className="text-fg-muted" aria-live="polite">
            {workload}
          </p>
        )}
      </div>
      {children}
    </header>
  )
}

/** A quiet, operational empty state: one line of what, one of what happens next. */
export function StaffEmpty({ title, body, icon: Icon }) {
  // A cleared queue is good news, so it gets a proper panel with the "all
  // caught up" illustration, not a thin strip above an empty page.
  return (
    <div className="flex flex-col items-center gap-6 overflow-hidden rounded-environment bg-seafoam px-6 py-8 text-center sm:flex-row sm:gap-8 sm:px-8 sm:text-left">
      <img src={queueClear} alt="" loading="lazy" className="w-full max-w-[18rem] shrink-0 rounded-card sm:w-[42%] sm:max-w-[22rem]" />
      <div className="flex flex-col items-center gap-2 sm:items-start">
        {Icon && (
          <span className="flex size-11 items-center justify-center rounded-full bg-panel text-brand shadow-card">
            <Icon size={22} aria-hidden="true" />
          </span>
        )}
        <p className="text-xl font-extrabold tracking-tight text-brand-deep sm:text-2xl">{title}</p>
        {body && <p className="max-w-md text-fg">{body}</p>}
      </div>
    </div>
  )
}

/**
 * What a queue row does, drawn as a button. Not a second control: the row's
 * name is its link and the whole row is clickable, so this is decoration for
 * the eye and hidden from assistive technology.
 */
export function QueueAction({ children, tone = 'secondary', hideOnPhone = false, className }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        // On a phone a row whose whole surface is the link can drop it.
        hideOnPhone ? 'hidden sm:inline-flex' : 'inline-flex',
        'shrink-0 items-center gap-1.5 self-start rounded-pill px-3.5 py-1.5 text-sm font-semibold md:self-center',
        tone === 'accent' ? 'bg-accent text-fg' : 'bg-panel text-brand-deep ring-1 ring-border-strong',
        className,
      )}
    >
      {children}
      <ArrowRight size={14} />
    </span>
  )
}
