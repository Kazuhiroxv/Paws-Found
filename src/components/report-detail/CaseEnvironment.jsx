import { cn } from '@/utils/cn'

/**
 * The report page's opening environment (Report Detail "photo-led search
 * story", 2026-11-16, after Kyle and Elara's mockup). Decorative only: hidden
 * from assistive technology, drawn in CSS and SVG with the design tokens, no
 * imagery. The reported pet's own photograph is the page's picture; this is
 * the ground it stands on.
 *
 *   lost      warm ivory and peach behind the photograph, seafoam hills at the
 *             right, an amber search radius with a dotted route reaching out
 *             from the name: an active search going outwards
 *   found     seafoam and teal, the radius centred on a teal pin with no
 *             outward route: a place where an animal was found
 *   resolved  returned (or closed): the same ground, calm; the radius fades
 *             and there is no pin or route, because the search has ended
 *   muted     not public (waiting for review, not approved, removed): a quiet
 *             neutral ground, so it never passes for a live listing
 *
 * @param {Object} props
 * @param {'lost'|'found'|'resolved'|'muted'} props.tone
 */
export function CaseEnvironment({ tone }) {
  const isLost = tone === 'lost'
  const isFound = tone === 'found'
  const isMuted = tone === 'muted'

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {/* The ground: two soft fields of colour, warm behind the photograph. */}
      <div
        className={cn(
          'absolute inset-0',
          isLost && 'bg-[radial-gradient(60rem_34rem_at_8%_0%,var(--color-accent-soft),transparent_70%),radial-gradient(52rem_30rem_at_100%_30%,var(--color-seafoam),transparent_70%)]',
          isFound && 'bg-[radial-gradient(60rem_34rem_at_8%_0%,var(--color-brand-soft),transparent_70%),radial-gradient(52rem_30rem_at_100%_30%,var(--color-seafoam),transparent_70%)]',
          tone === 'resolved' && 'bg-[radial-gradient(60rem_34rem_at_8%_0%,var(--color-warm-band),transparent_72%),radial-gradient(52rem_30rem_at_100%_30%,var(--color-surface-alt),transparent_70%)]',
          isMuted && 'bg-surface-muted/70',
        )}
      />

      {/* Seafoam hills along the lower right, cropped by the edge. */}
      {!isMuted && (
        <svg viewBox="0 0 900 260" preserveAspectRatio="none" className="absolute right-0 bottom-0 h-[38%] w-full lg:h-[46%] lg:w-[62%]">
          <path d="M0 260C120 210 230 120 360 128S560 40 700 70S860 30 900 22V260Z" className={tone === 'resolved' ? 'fill-surface-alt' : 'fill-seafoam'} />
          <path d="M260 260C360 200 470 170 580 176S780 130 900 112V260Z" className={tone === 'resolved' ? 'fill-surface-alt' : 'fill-seafoam-strong/70'} />
          <path d="M0 260C200 236 420 222 640 228S860 236 900 232V260Z" className="fill-surface" />
          {/* A ridge of pines, faint, on the far hill. */}
          {!isMuted && tone !== 'resolved' && (
            <g className="fill-brand/10">
              {[620, 642, 664, 790, 812].map((x, i) => (
                <path key={x} d={`M${x} ${92 - (i % 2) * 8}l9 22h-18Z`} />
              ))}
            </g>
          )}
        </svg>
      )}

      {/* Contours: an approximate place, very faint, across the upper right. */}
      {!isMuted && (
        <svg viewBox="0 0 600 300" fill="none" preserveAspectRatio="none" className="absolute top-0 right-0 hidden h-[70%] w-[46%] lg:block">
          {['M120 0C150 60 240 80 330 64S520 30 600 50', 'M60 0C110 100 250 130 380 116S540 96 600 110', 'M200 300C260 250 360 240 460 252S560 270 600 262'].map((d) => (
            <path key={d} d={d} className="stroke-brand/10" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
      )}

      {/* The search radius on phones and tablets, behind the name. From lg the
          page draws it beside the name instead, tied to the spark. */}
      {!isMuted && (
        <div className={cn('absolute top-[34%] -right-24 sm:top-[30%]', tone === 'resolved' ? 'opacity-50 lg:top-[16%] lg:right-[7%]' : 'lg:hidden')}>
          {['size-24', 'size-44', 'size-64', 'size-[22rem]'].map((ring, i) => (
            <span
              key={ring}
              className={cn(
                'absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 rounded-full border',
                ring,
                isLost ? 'border-accent/30' : 'border-brand/20',
                i === 2 && 'border-dashed',
              )}
            />
          ))}
          {(isLost || isFound) && <CasePin kind={isLost ? 'lost' : 'found'} className="absolute top-0 left-0 w-8 -translate-x-1/2 -translate-y-full lg:w-10" />}
        </div>
      )}

      {/* Leaves behind the photograph's lower corner and at the far right. */}
      {!isMuted && (
        <>
          <Leaves className="absolute bottom-[14%] -left-6 hidden w-52 lg:block" />
          <Leaves className="absolute -right-8 bottom-2 hidden w-44 -scale-x-100 lg:block" />
        </>
      )}
    </div>
  )
}

/**
 * The guest gate's environment: the same family, with nothing about any
 * report in it: a radius, a route and the hills.
 */
export function GateEnvironment() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(56rem_32rem_at_15%_10%,var(--color-accent-soft),transparent_70%),radial-gradient(52rem_30rem_at_90%_40%,var(--color-seafoam),transparent_70%)]" />
      <svg viewBox="0 0 900 260" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[34%] w-full">
        <path d="M0 260C120 200 260 130 400 140S620 60 760 84S880 60 900 56V260Z" className="fill-seafoam" />
        <path d="M200 260C330 210 480 186 620 192S820 150 900 140V260Z" className="fill-seafoam-strong/70" />
      </svg>
      <div className="absolute top-[28%] right-[12%]">
        {['size-24', 'size-48', 'size-72', 'size-[26rem]'].map((ring, i) => (
          <span key={ring} className={cn('absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 rounded-full border border-brand/20', ring, i === 2 && 'border-dashed')} />
        ))}
        <CasePin kind="found" className="absolute top-0 left-0 w-9 -translate-x-1/2 -translate-y-full" />
      </div>
      {/* From a lost sighting to the found pin, through the empty right half only. */}
      <svg viewBox="0 0 400 200" fill="none" preserveAspectRatio="none" className="absolute top-[30%] left-[54%] hidden h-[30%] w-[26%] lg:block">
        <path d="M4 196C80 190 120 110 210 126S330 60 396 6" className="stroke-accent" strokeWidth="2.5" strokeDasharray="5 8" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <CasePin kind="lost" className="absolute top-[52%] left-[52%] hidden w-8 lg:block" />
      <Leaves className="absolute bottom-6 -left-8 w-44" />
      <Leaves className="absolute -right-8 bottom-4 w-40 -scale-x-100" />
    </div>
  )
}

/**
 * From lg, beside the pet's name: for a lost report a dotted route leaves the
 * spark and climbs to an amber pin inside a search radius (a search going
 * outwards); for a found report there is no route, only a teal pin in its
 * radius close by (a place). Anchored to the name, so it never crosses text
 * whatever the name's length; the section clips it at the edge.
 */
export function NameRoute({ kind }) {
  const lost = kind === 'lost'
  return (
    <span aria-hidden="true" className={cn('pointer-events-none absolute bottom-[55%] left-[80%] hidden lg:block', lost ? 'h-14 w-60 xl:w-72' : 'h-10 w-20')}>
      {lost && (
        <svg viewBox="0 0 240 112" fill="none" preserveAspectRatio="none" className="absolute inset-0 size-full">
          <path d="M2 108C60 108 80 60 130 64S210 50 236 6" className="stroke-accent" strokeWidth="2.5" strokeDasharray="5 8" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      <span className="absolute top-0 right-0 translate-x-1/2 -translate-y-1/3">
        {['size-20', 'size-36', 'size-56', 'size-80'].map((ring, i) => (
          <span
            key={ring}
            className={cn('absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 rounded-full border', ring, lost ? 'border-accent/30' : 'border-brand/25', i === 2 && 'border-dashed')}
          />
        ))}
        <CasePin kind={kind} className="absolute top-0 left-0 w-10 -translate-x-1/2 -translate-y-full" />
      </span>
    </span>
  )
}

/** A map pin, amber with "!" or teal with a check, as on the Explore map. */
export function CasePin({ kind, className }) {
  const lost = kind === 'lost'
  return (
    <svg viewBox="0 0 32 40" className={cn('drop-shadow-sm', className)}>
      <path d="M16 39s14-12.5 14-23A14 14 0 0 0 2 16c0 10.5 14 23 14 23Z" className={lost ? 'fill-accent' : 'fill-brand'} />
      <circle cx="16" cy="16" r="8.5" className="fill-panel" />
      {lost ? (
        <path d="M16 11.5v5M16 20v.01" className="stroke-lost" strokeWidth="2.6" strokeLinecap="round" />
      ) : (
        <path d="m12.2 16.2 2.6 2.6 5-5.2" fill="none" className="stroke-found" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  )
}

/** A cluster of leaves in the brand's teals. */
function Leaves({ className }) {
  const leaf = 'M0 0C18-26 58-30 86-6C58 22 18 22 0 0Z'
  return (
    <svg viewBox="0 0 220 200" className={className}>
      <g className="fill-brand-hover">
        <path d={leaf} transform="translate(20 190) rotate(-70) scale(1.3)" opacity="0.85" />
        <path d={leaf} transform="translate(40 195) rotate(-40) scale(1.5)" opacity="0.8" />
        <path d={leaf} transform="translate(30 198) rotate(-10) scale(1.2)" opacity="0.7" />
      </g>
      <g className="fill-brand">
        <path d={leaf} transform="translate(70 200) rotate(-55) scale(1.1)" opacity="0.65" />
        <path d={leaf} transform="translate(10 160) rotate(-95) scale(0.9)" opacity="0.55" />
      </g>
    </svg>
  )
}
