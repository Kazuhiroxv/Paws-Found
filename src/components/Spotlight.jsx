import { cn } from '@/utils/cn'
import { followSpotlight } from '@/utils/spotlight'

/**
 * A showcase tile: icon, title, text and an optional visual, with the cursor
 * spotlight and a small lift on hover (none with reduced motion). Used by the
 * bento grids on Home, About and Help.
 *
 * @param {'light'|'warm'|'dark'} [props.tone]
 * @param {React.ElementType} [props.as]  e.g. 'a' or Link for a tile that is a link.
 */
export function ShowcaseTile({ icon: Icon, title, body, bodyClassName, className, children, tone = 'light', as: Component = 'article', ...rest }) {
  return (
    <Component
      {...rest}
      onPointerMove={followSpotlight}
      className={cn(
        'spotlight group relative isolate flex flex-col gap-3 overflow-hidden rounded-environment p-6 shadow-card ring-1 transition duration-300 hover:shadow-raised motion-safe:hover:-translate-y-1 sm:p-7',
        tone === 'dark' ? 'bg-brand-deep text-fg-inverted ring-black/10' : tone === 'warm' ? 'bg-accent-soft ring-accent/30' : 'bg-panel ring-border',
        className,
      )}
    >
      {Icon && (
        <span className={cn('flex size-11 items-center justify-center rounded-full', tone === 'dark' ? 'bg-white/10 text-accent' : 'bg-brand-soft text-brand-deep')}>
          <Icon size={22} aria-hidden="true" />
        </span>
      )}
      <h3 className={cn('text-xl font-extrabold tracking-tight', tone === 'dark' ? 'text-fg-inverted' : 'text-brand-deep')}>{title}</h3>
      {body && <p className={cn(tone === 'dark' ? 'text-seafoam' : 'text-fg', bodyClassName)}>{body}</p>}
      {children}
    </Component>
  )
}
