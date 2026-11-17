import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { cn } from '@/utils/cn'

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
    <header className="flex flex-col gap-3">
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
  return (
    <div className="flex items-start gap-4 rounded-[1.5rem] bg-seafoam px-5 py-6">
      {Icon && <Icon size={22} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />}
      <div>
        <p className="font-bold text-fg">{title}</p>
        {body && <p className="mt-0.5 text-fg-muted">{body}</p>}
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
