/** A restrained Admin empty state: what is (not) there, what to do next. */
export function AdminEmpty({ icon: Icon, title, body, children }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-[1.5rem] bg-seafoam px-5 py-6">
      <div className="flex items-start gap-4">
        {Icon && <Icon size={22} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />}
        <div>
          <p className="font-bold text-fg">{title}</p>
          {body && <p className="mt-0.5 text-fg-muted">{body}</p>}
        </div>
      </div>
      {children}
    </div>
  )
}
