/**
 * The one page header of the Admin Control Center (2026-11-18): the task as
 * the title, one line of what it is for or how much there is, then the
 * page's controls. No icon tile and no role line in capitals — the rail
 * already says whose workspace this is and at which level. Also sets the
 * browser tab title, like PageHeader.
 *
 * @param {Object} props
 * @param {string} props.title
 * @param {React.ReactNode} [props.lead]
 * @param {React.ReactNode} [props.children]  Controls under the lead line.
 */
export function AdminHeader({ title, lead, children }) {
  return (
    <header className="desk-head flex flex-col gap-1.5">
      <title>{`${title} · Paws&Found`}</title>
      <h1 className="text-[2rem] leading-tight font-extrabold tracking-[-0.02em] text-balance text-brand-deep sm:text-[2.5rem]">{title}</h1>
      {lead && <p className="max-w-3xl text-fg" aria-live="polite">{lead}</p>}
      {children && <div className="mt-2">{children}</div>}
    </header>
  )
}
