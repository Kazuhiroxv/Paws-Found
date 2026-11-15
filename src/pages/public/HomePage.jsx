import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Bird,
  Cat,
  ChevronDown,
  ClipboardList,
  Dog,
  Flag,
  Handshake,
  Heart,
  House,
  Layers,
  Lock,
  MapPin,
  PawPrint,
  Rabbit,
  Search,
  SearchCheck,
  Shield,
  ShieldCheck,
  TriangleAlert,
  Users,
} from 'lucide-react'
import heroDog from '@/assets/img-031-hero-dog.webp'
import heroCat from '@/assets/img-031-hero-cat.webp'
import reunionImage from '@/assets/img-027-homepage-reunion.webp'
import emptyReportsImage from '@/assets/empty-no-reports.png'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { Button, Container, EmptyState, LoadingSkeleton } from '@/components/ui'
import { ReportTypeBadge } from '@/components/ReportTypeBadge'
import { StatusBadge } from '@/components/StatusBadge'
import { REPORT_STATUSES, REPORT_TYPE_LABELS, speciesLabel } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { categoryService, petService } from '@/services'
import { optionsFromLabels } from '@/utils/options'
import { formatCardDate, formatDate, parseDateTime } from '@/utils/date'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'
import { Rich } from '@/i18n/Rich'
import { errorText } from '@/i18n/apiErrors'

/**
 * Public homepage, V2 (2026-11-08), built to Elara's Home V2 reference mockup,
 * then an art-direction pass: fewer, larger gestures, and a canvas that
 * reaches the edges of the window while the words stay at a readable width.
 *
 *   hero          the real dog and cat (IMG-031) inside a scene: teal shape,
 *                 seafoam and warm light, search rings, the route passing
 *                 behind them to an amber pin; search docked on the wave
 *   recent        the newest case dominant, four beside it in a staggered
 *                 column, the route arc re-entering from the left edge
 *   how it works  the route is the artwork: it sweeps across the full width
 *                 through four stations to the flag, and draws itself once
 *   reunited      the reunion photograph fills the panel's left half; one
 *                 story large, two small
 *   safety        one quiet row, the three points strung on a route
 *   closing call  the route arriving home
 *
 * Everything decorative is aria-hidden and pointer-events-none, and the
 * largest pieces appear from lg only. Nothing is invented: every number is
 * counted from the reports and every story is a report that reached
 * "returned". The footer is the approved sunset one (components/Footer.jsx).
 */
const PILL = 'rounded-pill!'

/** The route's dashed stroke, shared so every appearance reads as the same path. */
const ROUTE = { stroke: '#157a78', strokeWidth: 2.5, strokeDasharray: '7 9', strokeLinecap: 'round', fill: 'none' }

const loadRecentReports = () => petService.getRecentReports(5)

export function HomePage() {
  const rootRef = useRef(null)
  const recent = useAsync(loadRecentReports)
  useRevealOnce(rootRef)

  return (
    <>
      <title>{`Paws&Found — ${t('home.documentTitle')}`}</title>

      {/* RootLayout pads <main>; the homepage runs its own bands right up to
          the header and footer, so that padding is cancelled. */}
      <div ref={rootRef} className="-my-8 flex flex-col overflow-x-clip">
        <Hero latest={recent.data?.[0]} />
        <RecentReports {...recent} />
        <HowItWorks />
        <Reunions />
        <Safety />
        <ClosingCall />
      </div>
    </>
  )
}

/* -------------------------------------------------------------------------
   Motion. Opt-in from script: nothing is hidden or offset until the page has
   checked that motion is wanted (see index.css, "Homepage motion").
   ------------------------------------------------------------------------- */

const motionAllowed = () =>
  typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Sections rise into place once, the first time they scroll into view. Only
 * sections that start below the fold are held back, so the first screen never
 * flashes; keyboard focus entering a section shows it at once, without a fade.
 */
function useRevealOnce(rootRef) {
  useEffect(() => {
    const root = rootRef.current
    if (!root || !motionAllowed() || !('IntersectionObserver' in window)) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.dataset.reveal = 'shown'
          observer.unobserve(entry.target)
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.06 },
    )

    for (const element of root.querySelectorAll('[data-reveal]')) {
      if (element.getBoundingClientRect().top < window.innerHeight) continue
      element.dataset.reveal = 'pending'
      observer.observe(element)
    }

    const showFocused = (event) => {
      const section = event.target.closest('[data-reveal]')
      if (!section || 'instant' in section.dataset) return
      section.dataset.instant = ''
      section.dataset.reveal = 'shown'
      observer.unobserve(section)
    }
    root.addEventListener('focusin', showFocused)

    return () => {
      observer.disconnect()
      root.removeEventListener('focusin', showFocused)
    }
  }, [rootRef])
}

/**
 * The hero's depth: its layers drift a few pixels as the pointer moves.
 * Writes --px/--py (-1..1) on the scene at most once a frame; each layer turns
 * them into a translate with its own --depth (index.css, `hero-layer`). No
 * React state, so the mouse never re-renders anything. Mouse and trackpad
 * only: nothing is attached on a touch screen or with reduced motion.
 */
function useHeroDepth(ref) {
  useEffect(() => {
    const scene = ref.current
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    if (!scene || !finePointer || !motionAllowed()) return undefined

    let frame = 0
    let x = 0
    let y = 0
    const apply = () => {
      frame = 0
      scene.style.setProperty('--px', x.toFixed(3))
      scene.style.setProperty('--py', y.toFixed(3))
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(apply)
    }
    const move = (event) => {
      const box = scene.getBoundingClientRect()
      x = ((event.clientX - box.left) / box.width) * 2 - 1
      y = ((event.clientY - box.top) / box.height) * 2 - 1
      schedule()
    }
    const leave = () => {
      x = 0
      y = 0
      schedule()
    }

    scene.addEventListener('pointermove', move)
    scene.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(frame)
      scene.removeEventListener('pointermove', move)
      scene.removeEventListener('pointerleave', leave)
    }
  }, [ref])
}

/** Depth of each hero layer, in pixels of travel at the scene's edge. */
const DEPTH = { rings: -5, route: -4, glow: -1, blob: -2, dog: 4, cat: 6, reunited: 7, latest: 8 }
const depth = (name) => ({ '--depth': DEPTH[name] })

/* -------------------------------------------------------------------------
   Small marks from the mockup
   ------------------------------------------------------------------------- */

/** The three amber strokes beside each heading. Decoration only. */
function Spark({ className }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 26"
      fill="none"
      stroke="#f4a340"
      strokeWidth="2.6"
      strokeLinecap="round"
      className={cn('pointer-events-none inline-block h-auto w-[0.55em] shrink-0', className)}
    >
      <path d="M4 13 10 3M12 17l9-8M13 23l12-1" />
    </svg>
  )
}

/** A map pin in brand amber. Decoration only. */
function PinMark({ className }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 40" className={className}>
      <path d="M16 39s13-12.4 13-22.5C29 8.5 23.2 2 16 2S3 8.5 3 16.5C3 26.6 16 39 16 39Z" fill="#f4a340" />
      <circle cx="16" cy="16" r="5.5" fill="#fff" />
    </svg>
  )
}

/** The homepage's chapter heading, with its amber mark. */
function HomeHeading({ title, description, className }) {
  return (
    <div className={cn('max-w-2xl', className)}>
      <h2 className="flex items-start gap-1.5 text-[2rem] leading-[1.08] font-bold tracking-[-0.025em] text-fg sm:text-[2.5rem]">
        <span className="min-w-0 text-balance">{title}</span>
        <Spark className="mt-[-0.15em]" />
      </h2>
      {description && <p className="mt-2 text-[1.0625rem] text-fg-muted">{description}</p>}
    </div>
  )
}

/** "See all", as a quiet pill. */
function PillLink({ to, children }) {
  return (
    <Link
      to={to}
      className="group inline-flex h-11 items-center gap-2 rounded-pill border border-border-strong bg-panel px-5 font-semibold text-fg shadow-card transition-colors hover:border-brand/40 hover:text-brand-hover"
    >
      {children}
      <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  )
}

/* -------------------------------------------------------------------------
   Hero
   ------------------------------------------------------------------------- */

/** How many reports have reached "returned": counted, never written in. */
const loadReunitedCount = async () => {
  const reports = await petService.getReports()
  return reports.filter((report) => report.status === REPORT_STATUSES.RETURNED).length
}

function Hero({ latest }) {
  const sceneRef = useRef(null)
  useHeroDepth(sceneRef)

  return (
    <section className="relative">
      <div ref={sceneRef} className="relative isolate overflow-hidden pb-20 sm:pb-24">
        <HeroGround />

        <Container className="grid items-center gap-4 pt-10 sm:pt-12 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-6 lg:pt-10 xl:pt-12">
          <div className="flex min-w-0 flex-col gap-6 lg:pb-16">
            {/* `<spark>` in the string marks where the amber strokes go (after
                "bring" in English), so each language places them itself. */}
            <h1 className="max-w-[6.4em] text-[3rem] leading-[1] font-bold tracking-[-0.035em] text-fg sm:text-[4.25rem] xl:text-[4.75rem]">
              <Rich
                k="home.headline"
                tags={{
                  b: (text) => <HomeWord>{text}</HomeWord>,
                  spark: () => <Spark className="ml-[0.08em] align-top" />,
                }}
              />
            </h1>

            <p className="max-w-[31rem] text-lg leading-relaxed text-fg">{t('home.lead')}</p>

            <div className="grid gap-3 sm:flex sm:flex-wrap">
              <Button
                as={Link}
                to="/report/lost"
                variant="accent"
                size="lg"
                className={cn(PILL, 'shadow-raised sm:px-7')}
              >
                <TriangleAlert size={18} aria-hidden="true" />
                {t('nav.reportLost')}
              </Button>
              <Button
                as={Link}
                to="/report/found"
                variant="primary"
                size="lg"
                className={cn(PILL, 'bg-brand-hover! shadow-raised hover:bg-brand-deep! sm:px-7')}
              >
                <PawPrint size={18} aria-hidden="true" />
                {t('home.foundPet')}
              </Button>
            </div>
          </div>

          <PetsStage latest={latest} />
        </Container>

        {/* The wavy lower edge: the page's canvas rising into the hero. */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 90"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-14 w-full sm:h-20"
        >
          <path d="M0 52C180 18 380 6 600 34s420 52 640 22c90-12 150-22 200-20V90H0Z" className="fill-surface" />
        </svg>
      </div>

      {/* The search, docked across the wave. */}
      <Container className="relative z-20 -mt-16 sm:-mt-20">
        <div className="mx-auto max-w-[62rem]">
          <SearchBar />
        </div>
      </Container>
    </section>
  )
}

/**
 * The hero's ground: warm cream with soft green light where the mockup has a
 * blurred garden, a peach warmth on the left, and a grain so the large field
 * does not read as a flat fill. Full width at every size: the environment is
 * not held to the content's width.
 */
function HeroGround() {
  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#fdf6ec_0%,#fbf1e3_100%)]">
      <span className="absolute -top-24 -left-24 size-[22rem] rounded-full bg-[#b9d39c]/45 blur-3xl" />
      <span className="absolute top-1/3 -left-40 size-[24rem] rounded-full bg-peach blur-3xl" />
      <span className="absolute -top-32 right-[8%] size-[30rem] rounded-full bg-[#a6c98a]/45 blur-3xl" />
      <span className="absolute top-[30%] -right-24 size-[26rem] rounded-full bg-[#86b06d]/35 blur-3xl" />
      <span className="absolute -top-10 right-[38%] size-[16rem] rounded-full bg-[#cfe2b5]/50 blur-3xl" />
      <span className="grain absolute inset-0" />
    </div>
  )
}

/** "home.": the one word in the accent colour, set in italic. */
function HomeWord({ children }) {
  // Dark amber (#9a620f): 4.9:1 on the hero's cream. The bright brand amber
  // the mockup shows measured 1.8:1, which no heading may be.
  return <span className="font-serif font-bold text-lost italic">{children}</span>
}

/**
 * The scene behind and around the animals, back to front: wide search rings
 * reaching past the content edge, a seafoam light behind the dog and a warm
 * one by the cat, the teal shape, the route passing behind both to an amber
 * pin, then the dog, the cat and the two facts. Each layer drifts at its own
 * depth. Below lg the scene is simplified to the shape and the animals.
 */
function PetsStage({ latest }) {
  const { data: reunited } = useAsync(loadReunitedCount)

  return (
    <div className="relative -mx-4 h-[21rem] sm:mx-0 sm:h-[27rem] lg:h-[31rem]">
      {/* Search rings, centred on the dog and far larger than the stage. */}
      <div aria-hidden="true" className="hero-layer pointer-events-none absolute inset-0 hidden lg:block" style={depth('rings')}>
        <span className="absolute top-[48%] left-[50%] size-[36rem] -translate-1/2 rounded-full border border-brand/15" />
        <span className="absolute top-[48%] left-[50%] size-[50rem] -translate-1/2 rounded-full border border-brand/10" />
        <span className="absolute top-[48%] left-[50%] size-[66rem] -translate-1/2 rounded-full border border-dashed border-brand/10" />
      </div>

      <div aria-hidden="true" className="hero-layer pointer-events-none absolute inset-0" style={depth('glow')}>
        <span className="absolute top-[38%] left-[42%] size-[26rem] -translate-1/2 rounded-full bg-seafoam-strong/80 blur-3xl" />
        <span className="absolute top-[70%] left-[78%] hidden size-[18rem] -translate-1/2 rounded-full bg-[#ffd9a8]/60 blur-3xl sm:block" />
      </div>

      <div aria-hidden="true" className="hero-layer absolute inset-0" style={depth('blob')}>
        <svg viewBox="0 0 600 520" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 size-full">
          <defs>
            <linearGradient id="hero-blob" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#2b8f89" />
              <stop offset="1" stopColor="#0f625f" />
            </linearGradient>
            <radialGradient id="hero-blob-light" cx="0.35" cy="0.3" r="0.6">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.18" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path
            d="M118 196C126 98 214 38 316 46s206 54 222 150-8 168-60 236-170 120-262 92S72 452 70 362s40-110 48-166Z"
            fill="url(#hero-blob)"
          />
          <path
            d="M118 196C126 98 214 38 316 46s206 54 222 150-8 168-60 236-170 120-262 92S72 452 70 362s40-110 48-166Z"
            fill="url(#hero-blob-light)"
          />
        </svg>
      </div>

      {/* The route: in from the left, behind the dog, out past the cat, to the
          pin. The same dashed path reappears down the page. */}
      <div aria-hidden="true" className="hero-layer pointer-events-none absolute inset-0 hidden sm:block" style={depth('route')}>
        <svg viewBox="0 0 600 520" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 size-full overflow-visible">
          <path d="M-160 470C-40 470 20 380 70 300S170 150 220 150" {...ROUTE} stroke="#ffffff" strokeOpacity="0.95" />
          <path d="M220 150C330 150 430 190 500 250S640 330 700 300" {...ROUTE} stroke="#ffffff" strokeOpacity="0.9" />
          <path d="M520 296c48 18 70 64 58 112" {...ROUTE} stroke="#ffffff" strokeOpacity="0.9" />
        </svg>
        <PinMark className="absolute top-[22%] left-[33%] w-10 drop-shadow-md" />
      </div>

      {/* Dog behind and larger, cat forward and to the right; heights, not
          widths, so neither is ever stretched. */}
      <div className="hero-layer pointer-events-none absolute inset-0" style={depth('dog')}>
        <img
          src={heroDog}
          alt=""
          aria-hidden="true"
          width="874"
          height="1203"
          fetchPriority="high"
          className="absolute -bottom-[16%] left-[12%] h-[112%] w-auto max-w-none drop-shadow-[0_18px_24px_rgb(11_75_73/0.25)] select-none sm:left-[22%] lg:-bottom-[14%] lg:left-[20%]"
        />
      </div>
      <div className="hero-layer pointer-events-none absolute inset-0" style={depth('cat')}>
        <img
          src={heroCat}
          alt=""
          aria-hidden="true"
          width="597"
          height="956"
          className="absolute -bottom-[20%] left-[44%] h-[90%] w-auto max-w-none drop-shadow-[0_14px_20px_rgb(11_75_73/0.22)] select-none sm:left-[54%] lg:-bottom-[18%] lg:left-[53%]"
        />
      </div>

      {latest && (
        <div
          className="hero-layer absolute bottom-[22%] left-0 z-10 hidden w-[17rem] sm:block lg:bottom-[24%] lg:-left-[2%]"
          style={depth('latest')}
        >
          <LatestCard report={latest} />
        </div>
      )}

      {reunited > 0 && (
        <div className="hero-layer absolute top-[7%] right-0 z-10 hidden sm:block lg:-right-[2%]" style={depth('reunited')}>
          <p className="flex items-center gap-3 rounded-card bg-panel/95 py-2.5 pr-5 pl-3 shadow-raised ring-1 ring-black/5 backdrop-blur-sm">
            <span className="flex size-9 items-center justify-center rounded-full bg-seafoam text-brand-hover">
              <Heart size={17} aria-hidden="true" />
            </span>
            <span className="flex flex-col">
              <span className="text-xl leading-none font-bold text-fg tabular-nums">{reunited}</span>
              <span className="text-sm text-fg-muted">{t('home.statHome')}</span>
            </span>
          </p>
        </div>
      )}
    </div>
  )
}

/** The newest report, floating over the scene: proof the board is live. */
function LatestCard({ report }) {
  const photo = report.photos.find((p) => p.isPrimary) ?? report.photos[0]
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })

  return (
    <article className="group relative flex items-center gap-3 rounded-card bg-panel/95 p-2.5 pr-4 shadow-raised ring-1 ring-black/5 backdrop-blur-sm transition-shadow hover:shadow-raised has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-brand">
      <img
        src={photo?.url ?? photoPlaceholder}
        alt=""
        className="size-14 shrink-0 rounded-control bg-surface-muted object-cover object-[50%_35%]"
      />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="flex items-center gap-2 text-xs font-normal text-fg-muted">
          {t('home.latestLabel')}
          <ReportTypeBadge reportType={report.reportType} size="sm" />
        </p>
        {/* Not a heading: it would come before the page's own sections. */}
        <p className="truncate font-semibold text-fg">
          <Link to={`/pet/${report.id}`} className="after:absolute after:inset-0 after:rounded-card">
            {name}
          </Link>
        </p>
        <p className="flex items-center gap-1 truncate text-sm text-fg-muted">
          <MapPin size={13} className="shrink-0 text-fg-subtle" aria-hidden="true" />
          <span className="truncate">
            {report.location.city} · {formatCardDate(report.incidentDate)}
          </span>
        </p>
      </div>
    </article>
  )
}

const loadActiveCategories = () => categoryService.getActiveCategories()

/**
 * The search dock: three labelled segments, each with its icon, and the
 * button in one white bar (a stacked card on a phone). It hands off to
 * Explore through the URL, so there is one search implementation.
 */
function SearchBar() {
  const navigate = useNavigate()
  const { data: categories } = useAsync(loadActiveCategories)
  const [species, setSpecies] = useState('')
  const [city, setCity] = useState('')
  const [type, setType] = useState('')

  const submit = (event) => {
    event.preventDefault()

    const params = new URLSearchParams()
    if (species) params.set('species', species)
    if (city.trim()) params.set('city', city.trim())
    if (type) params.set('type', type)

    navigate(`/explore${params.toString() ? `?${params}` : ''}`)
  }

  const segment =
    'relative flex min-w-0 flex-col rounded-card px-4 py-2.5 transition-colors focus-within:bg-surface-muted hover:bg-surface-muted/60'
  const label = 'text-xs font-normal text-fg-muted'
  const control =
    'h-8 w-full min-w-0 bg-transparent text-base font-semibold text-fg placeholder:font-normal placeholder:text-fg-muted pointer-coarse:h-11'

  return (
    <form
      role="search"
      aria-label={t('home.findNear')}
      onSubmit={submit}
      className="flex flex-col gap-1 rounded-environment bg-panel p-2.5 shadow-raised ring-1 ring-black/5 md:flex-row md:items-center md:gap-0 md:rounded-pill md:pl-5"
    >
      <div className={cn(segment, 'md:flex-[1.1]')}>
        <label htmlFor="home-city" className={label}>
          {t('home.location')}
        </label>
        <div className="flex items-center gap-2">
          <MapPin size={17} className="shrink-0 text-brand" aria-hidden="true" />
          <input
            id="home-city"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder={t('home.cityPlaceholder')}
            className={cn(control, 'font-normal')}
          />
        </div>
      </div>

      <span className="hidden h-10 w-px shrink-0 bg-border md:block" aria-hidden="true" />

      <div className={cn(segment, 'md:flex-1')}>
        <label htmlFor="home-species" className={label}>
          {t('filters.species')}
        </label>
        <div className="flex items-center gap-2">
          <PawPrint size={17} className="shrink-0 text-brand" aria-hidden="true" />
          <SegmentSelect
            id="home-species"
            value={species}
            onChange={setSpecies}
            className={control}
            options={[
              { value: '', label: t('home.allSpecies') },
              ...(categories ?? []).map((c) => ({ value: c.id, label: speciesLabel(c.id, c.label) })),
            ]}
          />
        </div>
      </div>

      <span className="hidden h-10 w-px shrink-0 bg-border md:block" aria-hidden="true" />

      <div className={cn(segment, 'md:flex-[1.15]')}>
        <label htmlFor="home-type" className={label}>
          {t('filters.reportType')}
        </label>
        <div className="flex items-center gap-2">
          <Layers size={17} className="shrink-0 text-brand" aria-hidden="true" />
          <SegmentSelect
            id="home-type"
            value={type}
            onChange={setType}
            className={control}
            options={[{ value: '', label: t('home.lostAndFound') }, ...optionsFromLabels(REPORT_TYPE_LABELS)]}
          />
        </div>
      </div>

      <Button
        type="submit"
        size="lg"
        className={cn(PILL, 'mt-1 h-13 shrink-0 bg-brand-hover! px-8 hover:bg-brand-deep! md:mt-0 md:ml-3')}
      >
        <Search size={18} aria-hidden="true" />
        {t('explore.search')}
      </Button>
    </form>
  )
}

/** A native select drawn without its box, so it sits inside a search segment. */
function SegmentSelect({ id, value, onChange, options, className }) {
  return (
    <div className="relative min-w-0 flex-1">
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(className, 'cursor-pointer appearance-none pr-7')}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={16}
        className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2 text-fg-subtle"
        aria-hidden="true"
      />
    </div>
  )
}

/* -------------------------------------------------------------------------
   Recently reported
   ------------------------------------------------------------------------- */

/** Lucide has a face for the species we actually carry; anything else gets a paw. */
const SPECIES_ICONS = { dog: Dog, cat: Cat, bird: Bird, rabbit: Rabbit }

/** Browse by pet: chips that open Explore already filtered. */
function SpeciesRow() {
  const { data: categories } = useAsync(loadActiveCategories)
  if (!categories) return null

  // Dogs and cats first, because that is most of what gets reported; "Other"
  // left out, being the report form's catch-all.
  const order = ['dog', 'cat']
  const shown = categories
    .filter((category) => category.id !== 'other')
    .sort((a, b) => {
      const rank = (id) => (order.indexOf(id) === -1 ? order.length : order.indexOf(id))
      return rank(a.id) - rank(b.id) || a.label.localeCompare(b.label)
    })

  const chip =
    'inline-flex h-11 shrink-0 items-center gap-2 rounded-pill border px-4 text-sm font-semibold whitespace-nowrap shadow-card transition-colors'

  return (
    <nav aria-label={t('home.browseByPetLabel')}>
      <ul className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 lg:justify-end">
        <li className="snap-start">
          <Link to="/explore" className={cn(chip, 'border-brand/25 bg-brand-soft text-brand-hover')}>
            <Search size={16} aria-hidden="true" />
            {t('home.allReports')}
          </Link>
        </li>
        {shown.map((category) => {
          const Icon = SPECIES_ICONS[category.id] ?? PawPrint

          return (
            <li key={category.id} className="snap-start">
              <Link
                to={`/explore?species=${category.id}`}
                className={cn(chip, 'border-border-strong bg-panel text-fg hover:bg-surface-muted')}
              >
                <Icon size={16} className="text-brand" aria-hidden="true" />
                {speciesLabel(category.id, category.label)}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/**
 * The newest five reports. From lg: the newest dominant on the left, the four
 * others in two columns, the outer column set lower so the block reads as an
 * arranged page rather than a table. Tablets put the newest across the top;
 * phones swipe.
 */
function RecentReports({ data: reports, error, isLoading }) {
  return (
    <section data-reveal className="relative isolate pt-12 pb-16 sm:pt-14 sm:pb-24">
      {/* The canvas beyond the content: the route re-entering from the left
          edge where the hero's left off (from 2xl, where the margin can hold
          it without crossing the words), and a wide ring cropped by the right. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 hidden overflow-hidden lg:block">
        <svg viewBox="0 0 400 600" preserveAspectRatio="none" className="absolute top-0 left-0 hidden h-full w-[22vw] overflow-visible 2xl:block">
          <path d="M-40 20C140 60 220 160 160 300S120 520 260 640" {...ROUTE} strokeOpacity="0.35" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute top-[18%] -right-[18rem] size-[34rem] rounded-full border border-brand/10" />
        <span className="absolute top-[30%] -right-[10rem] size-[18rem] rounded-full bg-seafoam/70 blur-3xl" />
      </div>

      <Container className="flex flex-col gap-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <HomeHeading title={t('home.recent')} description={t('home.recentBody')} />
          <SpeciesRow />
        </div>

        {isLoading && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
            <span className="sr-only">{t('home.loadingRecent')}</span>
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="rounded-card border border-border bg-panel p-4">
                <LoadingSkeleton className="mb-4 aspect-4/3 w-full" />
                <LoadingSkeleton lines={3} />
              </div>
            ))}
          </div>
        )}

        {error && (
          <p role="alert" className="text-danger">
            {t('home.recentFailed', { message: errorText(error) })}
          </p>
        )}

        {!isLoading && !error && reports?.length === 0 && (
          <EmptyState
            illustration={emptyReportsImage}
            title={t('explore.none')}
            description={t('explore.noneBody')}
            action={
              <Button as={Link} to="/report/lost" variant="accent">
                {t('nav.reportLost')}
              </Button>
            }
          />
        )}

        {!isLoading && !error && reports?.length > 0 && (
          <ul className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pt-1 pb-3 sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)_minmax(0,1fr)] lg:gap-5">
            {reports.map((report, index) => (
              <li
                key={report.id}
                className={cn(
                  'flex w-[80%] shrink-0 snap-start sm:w-auto',
                  index === 0 && 'sm:col-span-2 lg:col-span-1 lg:row-span-2',
                  // The outer column sits 2.5rem lower: a staggered pair of
                  // columns beside the feature, not a uniform grid.
                  (index === 2 || index === 4) && 'lg:translate-y-10',
                )}
              >
                <CaseTile report={report} featured={index === 0} />
              </li>
            ))}
          </ul>
        )}
      </Container>
    </section>
  )
}

/**
 * One case on the homepage. Home-only on purpose: the shared PetCard serves
 * Explore and the dashboards and stays as it is. Same data, same link; the
 * featured one runs its photo edge to edge under a panel of facts.
 */
function CaseTile({ report, featured = false }) {
  const photo = report.photos.find((p) => p.isPrimary) ?? report.photos[0]
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })
  const breed = report.breed || t('home.unknownBreed')

  const frame =
    'group relative isolate flex w-full flex-col overflow-hidden ring-1 transition duration-200 hover:-translate-y-1 hover:shadow-raised has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-brand'
  const image = (
    <img
      src={photo?.url ?? photoPlaceholder}
      alt={photo?.url ? photo.alt : t('ui.noPhoto')}
      loading="lazy"
      className="size-full bg-surface-muted object-cover object-[50%_35%] transition-transform duration-500 group-hover:scale-[1.03]"
    />
  )
  const overlays = (
    <>
      <ReportTypeBadge reportType={report.reportType} className="absolute top-3 left-3 shadow-card" />
      <span className="absolute top-3 right-3 rounded-pill bg-panel/90 px-3 py-1 text-sm font-semibold text-fg shadow-card backdrop-blur-sm">
        {formatCardDate(report.incidentDate)}
      </span>
    </>
  )
  const nameLink = (
    <Link to={`/pet/${report.id}`} className="after:absolute after:inset-0">
      {name}
    </Link>
  )

  if (featured) {
    return (
      <article className={cn(frame, 'min-h-[26rem] rounded-environment bg-surface-muted shadow-raised ring-black/5 sm:aspect-[16/9] sm:min-h-0 lg:aspect-auto lg:min-h-[34rem]')}>
        <div className="absolute inset-0 -z-10">{image}</div>
        {/* A soft shade at the foot so the panel sits on the photograph. */}
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-1/3 bg-gradient-to-t from-black/25 to-transparent" />
        {overlays}
        <div className="mx-3 mt-auto mb-3 flex items-end justify-between gap-4 rounded-card bg-panel/95 px-5 py-4 shadow-raised backdrop-blur-sm sm:mx-5 sm:mb-5 sm:px-6 sm:py-5">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h3 className="text-2xl leading-tight font-bold tracking-tight text-fg sm:text-[1.75rem]">{nameLink}</h3>
            <p className="flex items-center gap-1.5 truncate text-fg-muted">
              <PawPrint size={15} className="shrink-0 text-fg-subtle" aria-hidden="true" />
              <span className="truncate">
                {speciesLabel(report.species)} · {breed}
              </span>
            </p>
            <p className="flex items-center gap-1.5 font-semibold text-fg">
              <MapPin size={15} className="shrink-0 text-brand" aria-hidden="true" />
              <span className="truncate">
                {report.location.city}, {report.location.province}
              </span>
            </p>
          </div>
          <StatusBadge status={report.status} variant="pill" />
        </div>
      </article>
    )
  }

  return (
    <article className={cn(frame, 'rounded-card bg-panel shadow-card ring-border hover:ring-accent/50')}>
      <div className="relative aspect-[2/1] overflow-hidden lg:aspect-[16/9]">
        {image}
        {overlays}
      </div>
      <div className="flex flex-1 flex-col gap-1 px-4 pt-3 pb-3.5">
        <h3 className="leading-snug font-bold text-fg">{nameLink}</h3>
        <p className="flex items-center gap-1.5 text-sm text-fg-muted">
          <PawPrint size={13} className="shrink-0 text-fg-subtle" aria-hidden="true" />
          <span className="truncate">{report.breed || speciesLabel(report.species)}</span>
        </p>
        <div className="mt-auto pt-1">
          <StatusBadge status={report.status} variant="dot" />
        </div>
      </div>
    </article>
  )
}

/* -------------------------------------------------------------------------
   How it works
   ------------------------------------------------------------------------- */

const STEPS = [
  { icon: ClipboardList, key: 'file' },
  { icon: SearchCheck, key: 'match' },
  { icon: ShieldCheck, key: 'verify' },
  { icon: Handshake, key: 'home' },
]

/**
 * Where each station sits on a laptop, and when the route reaches it. The
 * stations zig-zag down (centres at 44, 184, 114, 254px), so the route has to
 * travel to each one. `pt` offsets equal those centres minus the 44px half of
 * a station.
 */
const STATIONS = [
  { pt: 'lg:pt-0', delay: 500 },
  { pt: 'lg:pt-[140px]', delay: 900 },
  { pt: 'lg:pt-[70px]', delay: 1300 },
  { pt: 'lg:pt-[210px]', delay: 1700 },
]

/**
 * The route, in content-width units (0..1000 is the content's width, and it
 * runs well past both edges so it comes in from and leaves by the window's
 * edges at every width). Station centres: x 125/375/625/875, y as above.
 */
const HOW_ROUTE =
  'M-420 300C-250 300-150 44 0 44H125C250 44 250 184 375 184S500 114 625 114 750 254 875 254C950 254 990 216 1010 170'
const HOW_TAIL = 'M1010 170C1060 60 1200 40 1420 90'

/**
 * Four stations on one route. On a laptop the route is the artwork: a wide
 * soft band with the dashed path on it, sweeping from the window's left edge
 * through each station to the flag, drawn once as the section enters (a mask
 * reveals it), each station appearing as the line reaches it. On a phone the
 * route runs down the left. With reduced motion everything is simply there.
 */
function HowItWorks() {
  return (
    <section data-reveal className="relative isolate overflow-hidden pt-12 pb-16 sm:pt-16 sm:pb-20 lg:pb-24">
      {/* The broad soft waves behind the chapter, full width. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 400"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 -z-10 size-full"
      >
        <path d="M0 150C300 60 640 40 900 110s400 70 540 0V400H0Z" fill="#fdf1e4" />
        <path d="M0 230C360 170 720 150 1080 210S1360 250 1440 220V400H0Z" fill="#fcf6ee" />
      </svg>

      <Container className="flex flex-col gap-10 lg:gap-6">
        <HomeHeading title={t('home.howTitle')} description={t('home.howBody')} />

        <div className="relative lg:mt-4">
          <svg
            aria-hidden="true"
            viewBox="0 0 1000 340"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-0 top-0 hidden h-[340px] w-full overflow-visible lg:block"
          >
            <defs>
              <mask id="how-route-reveal" maskUnits="userSpaceOnUse" x="-500" y="-100" width="2000" height="600">
                <path d={HOW_ROUTE} pathLength="1" fill="none" stroke="#fff" strokeWidth="40" className="route-draw" />
              </mask>
            </defs>
            {/* The road the path is drawn on: a broad soft band, always there. */}
            <path d={HOW_ROUTE} fill="none" stroke="#f6dcc0" strokeOpacity="0.55" strokeWidth="34" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <path d={HOW_TAIL} fill="none" stroke="#f6dcc0" strokeOpacity="0.4" strokeWidth="34" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            {/* The path itself, drawn once. */}
            <path
              d={HOW_ROUTE}
              mask="url(#how-route-reveal)"
              {...ROUTE}
              strokeWidth="3"
              strokeOpacity="0.85"
              vectorEffect="non-scaling-stroke"
            />
            <path d={HOW_TAIL} {...ROUTE} strokeOpacity="0.3" vectorEffect="non-scaling-stroke" />
          </svg>

          {/* The flag where the route arrives (x 1010 of 1000, y 170). */}
          <span aria-hidden="true" className="absolute top-[132px] left-[calc(101%-6px)] hidden lg:block">
            <Flag size={38} className="fill-accent text-accent-hover drop-shadow" />
          </span>

          <ol className="relative flex flex-col gap-9 lg:grid lg:min-h-[360px] lg:grid-cols-4 lg:gap-6">
            {STEPS.map((step, index) => {
              const Icon = step.icon
              const last = index === STEPS.length - 1

              return (
                <li
                  key={step.key}
                  className={cn('route-stop relative flex gap-5 lg:flex-col lg:items-center lg:text-center', STATIONS[index].pt)}
                  style={{ '--stop-delay': `${STATIONS[index].delay}ms` }}
                >
                  {!last && (
                    <span
                      aria-hidden="true"
                      className="absolute top-[4.25rem] -bottom-9 left-[2.125rem] w-0 -translate-x-1/2 border-l-[2.5px] border-dashed border-brand/50 lg:hidden"
                    />
                  )}

                  {/* A station: a white disc on a soft halo, the number on it. */}
                  <span className="relative z-10 flex size-[4.25rem] shrink-0 items-center justify-center rounded-full bg-panel text-brand shadow-raised ring-1 ring-black/5 lg:size-[5.5rem] lg:ring-[10px] lg:ring-white/60">
                    <Icon size={28} className="lg:size-9" aria-hidden="true" />
                    <span className="absolute -top-1 -right-1 flex size-6 items-center justify-center rounded-full bg-brand-hover text-xs font-semibold text-fg-inverted lg:size-8 lg:text-sm">
                      {index + 1}
                    </span>
                  </span>

                  <div className="min-w-0 pt-1 lg:max-w-[15rem] lg:pt-0">
                    <h3 className="text-lg font-bold text-fg lg:mt-4 lg:text-[1.375rem]">{t(`home.steps.${step.key}`)}</h3>
                    <p className="mt-1 max-w-60 text-[0.9375rem] text-fg-muted lg:mx-auto">
                      {t(`home.steps.${step.key}Body`)}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      </Container>
    </section>
  )
}

/* -------------------------------------------------------------------------
   Reunited
   ------------------------------------------------------------------------- */

/**
 * Real reunions, from the seed data: reports that actually reached
 * `returned`, with their own photographs. No testimonials.
 */
const loadReunions = () => petService.getReports({ status: REPORT_STATUSES.RETURNED, limit: 3 })

const storyHeading = (report) =>
  report.petName
    ? t('home.storyNamed', { name: report.petName })
    : t('home.storyUnnamed', { species: speciesLabel(report.species).toLowerCase(), city: report.location.city })

const primaryPhoto = (report) => {
  const photo = report.photos.find((p) => p.isPrimary) ?? report.photos[0]
  return photo?.url ?? photoPlaceholder
}

/**
 * The emotional anchor: the reunion photograph fills the panel's left half
 * edge to edge (the panel crops it), the hand-drawn heart straddles its edge,
 * one story is told large and two more sit small beneath it.
 */
function Reunions() {
  const { data: reunions } = useAsync(loadReunions)
  const [lead, ...more] = (reunions ?? []).slice(0, 3)

  return (
    <section data-reveal className="relative isolate px-3 py-4 sm:px-4 lg:px-6">
      {/* Beyond the panel: a peach glow and the route fading out to the right. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 hidden lg:block">
        <span className="absolute top-1/2 -left-40 size-[30rem] -translate-y-1/2 rounded-full bg-peach/70 blur-3xl" />
        <svg viewBox="0 0 300 400" preserveAspectRatio="none" className="absolute top-0 right-0 h-full w-[18vw]">
          <path d="M0 40C120 60 200 140 180 240S220 380 320 400" {...ROUTE} stroke="#f4a340" strokeOpacity="0.45" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>

      <div className="relative mx-auto max-w-[88rem] overflow-hidden rounded-environment bg-[linear-gradient(135deg,#fff4e8_0%,#fdeadb_100%)] shadow-card ring-1 ring-black/5">
        <div className="grid lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
          {/* The photograph, flush to the panel's edges from lg. */}
          <div className="relative p-4 sm:p-6 lg:p-0">
            <img
              src={reunionImage}
              alt={t('home.reunionAlt')}
              width="1448"
              height="1086"
              loading="lazy"
              decoding="async"
              className="aspect-[4/3] w-full rounded-environment object-cover object-[52%_42%] shadow-raised lg:absolute lg:inset-0 lg:aspect-auto lg:h-full lg:rounded-none lg:shadow-none"
            />
            {/* The hand-drawn heart, over the photograph's top corner. */}
            <svg
              aria-hidden="true"
              viewBox="0 0 80 80"
              fill="none"
              stroke="#ffffff"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pointer-events-none absolute top-[8%] left-[8%] w-16 drop-shadow sm:w-24"
            >
              <path d="M40 66C22 52 12 42 12 30c0-9 7-15 15-15 6 0 10 3 13 8 3-5 7-8 13-8 8 0 15 6 15 15 0 12-10 22-28 36Z" />
              <path d="M8 8l6 6M40 4v7M70 10l-5 5" />
            </svg>
          </div>

          <div className="relative flex min-w-0 flex-col gap-5 px-5 pt-2 pb-8 sm:px-10 sm:pb-10 lg:min-h-[34rem] lg:justify-center lg:py-14 lg:pr-14 lg:pl-16">
            {/* The large heart straddling the photograph's edge, behind the words. */}
            <svg
              aria-hidden="true"
              viewBox="0 0 120 110"
              fill="none"
              className="pointer-events-none absolute top-10 -left-14 hidden w-28 lg:block"
            >
              <path
                d="M60 100C30 78 8 60 8 38 8 22 20 10 35 10c11 0 19 6 25 15 6-9 14-15 25-15 15 0 27 12 27 28 0 22-22 40-52 62Z"
                stroke="#f4a340"
                strokeWidth="3"
                strokeDasharray="6 7"
                strokeLinecap="round"
              />
            </svg>

            <h2 className="flex items-start gap-2.5 text-[2rem] leading-[1.08] font-bold tracking-[-0.025em] text-fg sm:text-[2.5rem]">
              <Heart size={34} className="mt-1 shrink-0 text-brand" aria-hidden="true" />
              <span>{t('home.reunited')}</span>
              <Spark className="mt-[-0.15em]" />
            </h2>
            <p className="-mt-2 text-[1.0625rem] text-fg">{t('home.reunitedBody')}</p>

            {lead && <LeadStory report={lead} />}

            {more.length > 0 && (
              <ul className="flex flex-col divide-y divide-black/8">
                {more.map((report) => (
                  <li key={report.id}>
                    <ReunionRow report={report} />
                  </li>
                ))}
              </ul>
            )}

            <p className="text-sm text-fg-muted">{t('home.reunitedNote')}</p>

            <div>
              <PillLink to="/explore?status=returned">{t('home.seeReunions')}</PillLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** One reunion, told large: its own photograph, who is home, how long it took. */
function LeadStory({ report }) {
  const days = daysToReunion(report)

  return (
    <article className="relative flex items-center gap-5 rounded-card bg-white/70 p-4 shadow-card ring-1 ring-black/5 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-brand sm:p-5">
      <img
        src={primaryPhoto(report)}
        alt=""
        loading="lazy"
        className="size-24 shrink-0 rounded-card bg-surface-muted object-cover object-[50%_35%] sm:size-28"
      />
      <div className="flex min-w-0 flex-col gap-1.5">
        <h3 className="text-[1.75rem] leading-tight font-bold tracking-tight text-fg sm:text-[2.1rem]">
          {storyHeading(report)}
        </h3>
        {days !== null && (
          <span className="w-fit rounded-pill bg-success-soft px-3 py-1 text-sm font-semibold text-success-ink">
            {t('home.reunitedIn', { count: days })}
          </span>
        )}
        <Link
          to={`/pet/${report.id}`}
          className="group inline-flex w-fit items-center gap-1.5 font-semibold text-brand-hover after:absolute after:inset-0 after:rounded-card hover:underline"
        >
          {report.petName ? t('home.readStoryNamed', { name: report.petName }) : t('home.readStory')}
          <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  )
}

/** A supporting reunion: smaller, one line of what happened. */
function ReunionRow({ report }) {
  return (
    <Link to={`/pet/${report.id}`} className="group flex items-center gap-3 py-2.5">
      <img
        src={primaryPhoto(report)}
        alt=""
        loading="lazy"
        className="size-11 shrink-0 rounded-control bg-surface-muted object-cover object-[50%_35%]"
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold text-fg group-hover:underline">{storyHeading(report)}</span>
        <span className="truncate text-sm text-fg-muted">
          {t('home.storyBody', {
            type: REPORT_TYPE_LABELS[report.reportType].toLowerCase(),
            city: report.location.city,
            date: formatDate(report.incidentDate),
          })}
        </span>
      </span>
      <ArrowRight size={17} className="shrink-0 text-brand transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  )
}

/**
 * How long the case took, from the report date to the entry that marked it
 * returned. Read straight off `statusHistory`, so it cannot disagree with the
 * timeline on the report itself.
 */
function daysToReunion(report) {
  const returned = report.statusHistory.find((entry) => entry.status === REPORT_STATUSES.RETURNED)
  if (!returned) return null

  const ms = parseDateTime(returned.createdAt) - parseDateTime(report.incidentDate)
  if (Number.isNaN(ms) || ms < 0) return null
  return Math.max(1, Math.round(ms / 86400000))
}

/* -------------------------------------------------------------------------
   Safety
   ------------------------------------------------------------------------- */

const SAFE = [
  { icon: Lock, key: 'private' },
  { icon: ShieldCheck, key: 'coordinator' },
  { icon: Users, key: 'public' },
]

/**
 * The quietest chapter: the heading with its shield, then three points. A
 * large faint pin sits in the right margin where there is one (2xl).
 */
function Safety() {
  return (
    <section data-reveal className="relative isolate overflow-hidden py-12 sm:py-16">
      <span aria-hidden="true" className="absolute top-1/2 -left-16 -z-10 size-40 -translate-y-1/2 rounded-full bg-peach/80" />
      <span aria-hidden="true" className="absolute top-[20%] left-20 -z-10 size-10 rounded-full bg-peach" />
      <MapPin
        aria-hidden="true"
        strokeWidth={1}
        className="absolute top-1/2 -right-6 -z-10 hidden size-72 -translate-y-1/2 text-brand/8 2xl:block"
      />

      <Container className="flex flex-col gap-8 lg:flex-row lg:items-center lg:gap-10">
        <div className="flex shrink-0 items-start gap-4 lg:w-[22rem]">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent-soft">
            <Shield size={30} className="text-accent-hover" aria-hidden="true" />
          </span>
          <h2 className="flex items-end gap-1 text-[1.75rem] leading-[1.12] font-bold tracking-[-0.02em] text-fg sm:text-[2rem]">
            <span className="text-balance">{t('home.safetyTitle')}</span>
            <Spark className="mb-[-0.1em] rotate-90" />
          </h2>
        </div>

        <div className="relative flex-1">
          <ul className="relative grid gap-6 sm:grid-cols-3">
            {SAFE.map((item) => {
              const Icon = item.icon

              return (
                <li key={item.key} className="flex items-start gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-seafoam text-brand-hover ring-4 ring-surface">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-semibold text-fg">{t(`home.safe.${item.key}`)}</span>
                    <span className="text-sm text-fg-muted">{t(`home.safe.${item.key}Body`)}</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      </Container>
    </section>
  )
}

/* -------------------------------------------------------------------------
   Closing call
   ------------------------------------------------------------------------- */

/**
 * The journey's destination: the route crosses the band from the left and
 * arrives at a home marker; a large faint pin is cropped by the band's right
 * edge. The last thing on the page is the first thing somebody came to do.
 */
function ClosingCall() {
  return (
    <section data-reveal className="px-3 pb-10 sm:px-4 sm:pb-12 lg:px-6">
      <div className="relative isolate mx-auto max-w-[88rem] overflow-hidden rounded-environment bg-[linear-gradient(100deg,#0b4b49_0%,#11625f_45%,#18807b_100%)] text-fg-inverted shadow-raised">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <span className="absolute -top-20 left-[30%] size-[26rem] rounded-full bg-[#2fa39c]/25 blur-3xl" />
          <MapPin strokeWidth={0.8} className="absolute -right-12 -bottom-24 hidden size-[22rem] text-white/7 md:block" />
          <svg viewBox="0 0 1200 200" preserveAspectRatio="none" className="absolute inset-0 hidden size-full md:block">
            <path d="M-10 170C120 170 140 110 230 104S380 150 520 128 700 40 860 52 1040 30 1120 36" fill="none" stroke="#ffffff" strokeOpacity="0.32" strokeWidth="2" strokeDasharray="7 9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>

        {/* Home, where the route arrives: the band's top-right corner (x 1120
            of 1200, y 36 of 200), clear of the buttons. */}
        <span
          aria-hidden="true"
          className="absolute top-[calc(18%-1.25rem)] left-[calc(93.3%-1.25rem)] hidden size-10 items-center justify-center rounded-full bg-accent text-fg shadow-raised md:flex"
        >
          <House size={20} />
        </span>

        <Container>
          <div className="flex flex-col items-start gap-6 py-10 sm:py-12 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:py-12">
            <div className="max-w-xl">
              <h2 className="flex items-start gap-1.5 text-[2rem] leading-[1.08] font-bold tracking-[-0.025em] sm:text-[2.6rem]">
                <span className="text-balance">{t('home.closingTitle')}</span>
                <Spark className="mt-[-0.15em]" />
              </h2>
              <p className="mt-2 text-fg-inverted">{t('home.closingBody')}</p>
            </div>

            {/* The site-wide focus ring is teal, invisible on this band: white instead. */}
            <div className="relative z-10 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <Button
                as={Link}
                to="/report/lost"
                variant="accent"
                size="lg"
                className={cn(PILL, 'focus-visible:outline-white sm:px-7')}
              >
                <TriangleAlert size={18} aria-hidden="true" />
                {t('nav.reportLost')}
              </Button>
              <Button
                as={Link}
                to="/report/found"
                variant="ghost"
                size="lg"
                // Transparent on the band, white outline and label: white on
                // the band's darkest-to-lightest teal is 9.9:1 to 4.7:1.
                className={cn(PILL, 'border border-white/85 text-fg-inverted! hover:bg-white/10! focus-visible:outline-white sm:px-7')}
              >
                <PawPrint size={18} aria-hidden="true" />
                {t('home.foundPet')}
              </Button>
              <Link
                to="/explore"
                className="group inline-flex h-12 items-center gap-2 rounded-pill px-3 font-semibold text-fg-inverted underline decoration-white/60 underline-offset-4 hover:decoration-white focus-visible:outline-white"
              >
                {t('home.closingExplore')}
                <ArrowRight size={18} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Container>
      </div>
    </section>
  )
}
