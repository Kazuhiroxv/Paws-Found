import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ChevronDown, MapPin, PencilLine, Save, Search, ShieldCheck, X } from 'lucide-react'
import helpHero from '@/assets/img-033-help-hero.webp'
import lostPhoto from '@/assets/pet-001-milo-1.jpg'
import foundPhoto from '@/assets/pet-002-dog.jpg'
import { Container } from '@/components/ui'
import { RadarOrnament, RouteOrnament } from '@/components/Ornament'
import { PatternVeil, WovenVeil } from '@/components/PatternVeil'
import { PROJECT_ADMINISTRATOR_NAME, PROJECT_CONTACT_EMAIL } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { useHashScroll } from '@/hooks/useHashScroll'
import { motionAllowed, useRevealOnce, useScrollSpy } from '@/hooks/useMotion'
import { userService } from '@/services'
import { cn } from '@/utils/cn'
import { t, tList } from '@/i18n'

/** The topic rail, in page order: each is a section id below. */
const RAIL = ['reporting', 'matches', 'verification', 'safety', 'privacy', 'account', 'questions']
const FAQ_GROUPS = ['reporting', 'matches', 'general']
const SAFETY_RULES = ['public', 'daylight', 'holdBack', 'onPlatform']

/** Where each photo label sits over the example photo from sm. */
const LABEL_SPOTS = ['sm:top-5 sm:left-5', 'sm:top-5 sm:right-5', 'sm:bottom-5 sm:left-5', 'sm:bottom-5 sm:right-5']

/** The search placeholder, sized to the field: the long example does not fit a phone. */
const WIDE_ENOUGH = '(min-width: 640px)'
function useSearchPlaceholder() {
  const [isWide, setIsWide] = useState(() => window.matchMedia(WIDE_ENOUGH).matches)
  useEffect(() => {
    const query = window.matchMedia(WIDE_ENOUGH)
    const update = () => setIsWide(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return isWide ? 'help.placeholderLong' : 'help.placeholderShort'
}

const fill = (text) => text.replace('{name}', PROJECT_ADMINISTRATOR_NAME).replace('{email}', PROJECT_CONTACT_EMAIL)

/** Every question, in the language showing, with the group it belongs to. */
function allQuestions() {
  return FAQ_GROUPS.flatMap((group) => tList(`help.faq.groups.${group}.faqs`).map((faq) => ({ group, q: faq.q, a: fill(faq.a) })))
}

/**
 * Help — guided support (composition pass, 2026-11-18).
 *
 * Every screen has one dominant idea: the opening (search and the four tasks
 * beside the street photograph), the photo guidance, the match comparison,
 * the safety checklist, the questions. The content and its facts are the
 * approved editorial pass; this pass is the composition.
 *
 * The search is the same client-side filter over the questions, with a live
 * count; the four tasks are real routes, My reports only when signed in.
 */
export function HelpPage() {
  useHashScroll()
  const root = useRef(null)
  useRevealOnce(root)
  const active = useScrollSpy(RAIL)
  const { data: viewer } = useAsync(userService.getCurrentUser)
  const [query, setQuery] = useState('')
  const placeholder = useSearchPlaceholder()
  const needle = query.trim().toLowerCase()
  const questions = allQuestions()
  const shown = needle ? questions.filter((item) => `${item.q} ${item.a}`.toLowerCase().includes(needle)) : questions

  return (
    <div ref={root} className="-my-8 flex flex-col">
      <Opening
        query={query}
        onQuery={setQuery}
        placeholder={placeholder}
        resultLine={needle ? (shown.length ? t('help.resultsMatch', { count: shown.length, query }) : t('help.resultsNone', { query })) : ''}
        signedIn={Boolean(viewer)}
      />
      <TopicRail active={needle ? null : active} />

      {needle ? (
        <section aria-labelledby="results-heading" className="bg-surface py-10">
          <Container className="flex flex-col gap-4">
            <h2 id="results-heading" className="text-2xl font-extrabold tracking-tight text-brand-deep">{t('help.faq.title')}</h2>
            {shown.length > 0 && <QuestionRows items={shown} />}
          </Container>
        </section>
      ) : (
        <>
          <Reporting />
          <Matches />
          <SafetyBand />
          <PrivacyAndAccount />
          <Questions questions={questions} />
          <Closing signedIn={Boolean(viewer)} />
        </>
      )}
    </div>
  )
}

/** The four things people come to Help to do; My reports only when signed in. */
function TaskActions({ signedIn, className }) {
  const tasks = [
    { to: '/report/lost', key: 'lost', tone: 'bg-accent text-fg hover:bg-accent-hover' },
    { to: '/report/found', key: 'found', tone: 'bg-brand-deep text-fg-inverted hover:bg-brand-hover' },
    { to: '/explore', key: 'browse', tone: 'bg-panel text-brand-deep ring-1 ring-border-strong hover:bg-surface' },
    ...(signedIn ? [{ to: '/dashboard/reports', key: 'mine', tone: 'bg-panel text-brand-deep ring-1 ring-border-strong hover:bg-surface' }] : []),
  ]
  return (
    <ul className={cn('flex flex-wrap gap-2.5', className)} aria-label={t('help.tasksLabel')}>
      {tasks.map((task) => (
        <li key={task.key}>
          <Link
            to={task.to}
            className={cn(
              'group inline-flex min-h-11 items-center gap-2 rounded-pill px-4 py-2 text-sm font-bold shadow-card transition hover:-translate-y-0.5 hover:shadow-raised active:translate-y-0 motion-reduce:hover:translate-y-0',
              task.tone,
            )}
          >
            {t(`help.tasks.${task.key}`)}
            <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/**
 * The opening: words and tools on the left, the street photograph on the
 * right. From lg the photograph is the band itself (its left side is already
 * a soft ivory field for the words); below lg it follows the tools as its own
 * wide picture, so the search and tasks come first on a phone.
 */
function Opening({ query, onQuery, placeholder, resultLine, signedIn }) {
  return (
    <section className="relative isolate overflow-hidden bg-warm-band">
      <picture>
        <source media="(min-width: 64rem)" srcSet={helpHero} />
        <img
          src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
          alt=""
          fetchPriority="high"
          className="image-settle absolute inset-0 -z-10 hidden size-full object-cover object-[70%_45%] lg:block"
        />
      </picture>
      <Container className="relative flex flex-col gap-5 pt-9 pb-8 sm:pt-12 lg:min-h-[30rem] lg:justify-center lg:pb-14 xl:min-h-[33rem]">
        <div className="flex max-w-xl flex-col gap-3 lg:max-w-[42%]">
          <title>{`${t('help.title')} · Paws&Found`}</title>
          <h1 className="rise-in text-[2.4rem] leading-[1.03] font-extrabold tracking-[-0.03em] text-brand-deep sm:text-[3.4rem]">{t('help.title')}</h1>
          <p className="rise-in text-lg text-fg" style={{ '--i': 1 }}>{t('help.lead')}</p>
        </div>

        <div className="rise-in flex max-w-xl flex-col gap-1.5 lg:max-w-[44%]" style={{ '--i': 2 }}>
          <label className="relative block">
            <span className="sr-only">{t('help.searchLabel')}</span>
            <Search size={19} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-brand" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => onQuery(event.target.value)}
              placeholder={t(placeholder)}
              className="h-14 w-full rounded-pill border border-border-strong bg-panel pr-12 pl-12 text-base text-fg shadow-raised placeholder:text-fg-muted"
            />
            {query && (
              <button type="button" onClick={() => onQuery('')} className="absolute top-1/2 right-3 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-fg-muted hover:bg-surface-muted">
                <X size={17} aria-hidden="true" />
                <span className="sr-only">{t('help.clearSearch')}</span>
              </button>
            )}
          </label>
          <p className="min-h-5 px-2 text-sm font-semibold text-fg" aria-live="polite">{resultLine}</p>
        </div>

        <div className="rise-in" style={{ '--i': 3 }}>
          <TaskActions signedIn={signedIn} className="max-w-xl lg:max-w-[46%]" />
        </div>

        {/* Phones and tablets: the photograph after the tools, cropped to the pair. */}
        <img src={helpHero} alt="" loading="lazy" className="aspect-[16/9] w-full rounded-[1.75rem] object-cover object-[78%_50%] sm:aspect-[21/9] lg:hidden" />
      </Container>
    </section>
  )
}

/** One line of topics continuing the opening; scrolls sideways on a phone. */
/**
 * The topic rail: a floating capsule that straddles the hero's lower edge and
 * then sticks under the header. A single marker slides to the current topic
 * (scroll spy), and a hairline along its foot shows how far through the page
 * you are. Zero height in the flow, so it never leaves a band of its own.
 */
function TopicRail({ active }) {
  const scroller = useRef(null)
  const [mark, setMark] = useState(null)

  useEffect(() => {
    const box = scroller.current
    const measure = () => {
      const link = active && box?.querySelector(`a[href="#${active}"]`)
      if (!link) return setMark(null)
      setMark({ x: link.offsetLeft, w: link.offsetWidth })
      // On a phone the rail scrolls sideways: keep the current topic in view.
      if (box.scrollWidth > box.clientWidth) {
        box.scrollTo({ left: link.offsetLeft - (box.clientWidth - link.offsetWidth) / 2, behavior: motionAllowed() ? 'smooth' : 'auto' })
      }
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [active])

  return (
    <nav aria-label={t('help.topicsLabel')} className="pointer-events-none sticky top-[104px] z-20 h-0">
      <Container className="flex -translate-y-1/2 justify-center">
        <div className="pointer-events-auto relative max-w-full overflow-hidden rounded-pill bg-panel shadow-raised ring-1 ring-brand/10">
          <div ref={scroller} className="relative overflow-x-auto p-1.5 [scrollbar-width:none]">
            <span
              aria-hidden="true"
              className="absolute top-1.5 bottom-1.5 left-0 rounded-pill bg-brand-deep transition-[transform,width,opacity] duration-300 ease-out motion-reduce:transition-none"
              style={{ width: mark?.w ?? 0, transform: `translateX(${mark?.x ?? 0}px)`, opacity: mark ? 1 : 0 }}
            />
            <ul className="flex">
              {RAIL.map((id) => (
                <li key={id} className="shrink-0">
                  <a
                    href={`#${id}`}
                    aria-current={active === id ? 'true' : undefined}
                    className={cn(
                      'relative inline-flex min-h-10 items-center rounded-pill px-4 text-sm font-bold whitespace-nowrap transition-colors duration-300 motion-reduce:transition-none',
                      active === id ? 'text-fg-inverted' : 'text-brand-deep hover:bg-brand-soft focus-visible:bg-brand-soft',
                    )}
                  >
                    {t(`help.rail.${id}`)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <span aria-hidden="true" className="rail-progress absolute inset-x-5 bottom-0 h-[2px] rounded-pill bg-accent" />
        </div>
      </Container>
    </nav>
  )
}

function SectionHead({ id, title, lead, tone = 'light', className }) {
  return (
    <div className={cn('flex max-w-2xl flex-col gap-2', className)}>
      <h2 id={`${id}-heading`} className={cn('text-[1.75rem] leading-tight font-extrabold tracking-tight sm:text-[2.4rem]', tone === 'dark' ? 'text-fg-inverted' : 'text-brand-deep')}>
        {title}
      </h2>
      {lead && <p className={cn('sm:text-lg', tone === 'dark' ? 'text-seafoam' : 'text-fg')}>{lead}</p>}
    </div>
  )
}

/** A report's life once you start it, in order: the four short notes. */
const LIFECYCLE = [
  { key: 'drafts', Icon: Save },
  { key: 'location', Icon: MapPin },
  { key: 'review', Icon: ShieldCheck },
  { key: 'revisions', Icon: PencilLine },
]

/**
 * Reporting: what a Lost and a Found report need, beside the dominant image —
 * a real photo with the four things a useful photo shows labelled on it (a
 * list, read in order; from sm the labels sit over the photo's corners).
 * Underneath, the four notes become what they are: a sequence, drawn as a
 * short route from draft to published.
 */
function Reporting() {
  const labels = tList('help.reporting.photoLabels')
  const tips = tList('help.reporting.photoTips')
  return (
    <section id="reporting" data-reveal tabIndex={-1} aria-labelledby="reporting-heading" className="relative isolate scroll-mt-32 overflow-hidden bg-surface pt-16 pb-10 outline-none sm:pt-20 sm:pb-14">
      <PatternVeil className="opacity-70" />
      <RouteOrnament tone="amber" size={620} strength={1.8} className="-top-6 -right-48" />
      <Container className="flex flex-col gap-10 sm:gap-12">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,7fr)] lg:items-center lg:gap-14">
          <div className="flex flex-col gap-6">
            <SectionHead id="reporting" title={t('help.reporting.title')} lead={t('help.reporting.lead')} />
            <div className="flex flex-col gap-3">
              {['lost', 'found'].map((key) => (
                <div key={key} className="soft-enter flex flex-col gap-2 rounded-card bg-panel p-5 shadow-card ring-1 ring-border sm:flex-row sm:gap-5" style={{ '--i': key === 'lost' ? 1 : 2 }}>
                  <h3 className={cn('self-start rounded-pill px-3.5 py-1 text-base font-extrabold sm:min-w-[5.5rem] sm:text-center', key === 'lost' ? 'bg-lost-soft text-lost' : 'bg-found-soft text-found')}>
                    {t(`help.reporting.${key}Title`)}
                  </h3>
                  <p className="text-[0.95rem] text-fg">{t(`help.reporting.${key}Body`)}</p>
                </div>
              ))}
            </div>
          </div>

          <figure className="soft-enter overflow-hidden rounded-environment bg-warm-band shadow-raised" style={{ '--i': 1, '--from-x': '28px' }}>
            <div className="relative overflow-hidden">
              <img src={lostPhoto} alt={t('help.reporting.photoAlt')} loading="lazy" className="depth-scroll aspect-[3/2] w-full object-cover object-[50%_45%]" />
              <ul className="flex flex-wrap gap-1.5 px-4 pt-4 sm:contents">
                {labels.map((label, index) => (
                  <li key={label} className={cn('label-pop rounded-control bg-panel/95 px-3 py-1.5 text-sm font-bold text-fg shadow-card sm:absolute', LABEL_SPOTS[index])} style={{ '--i': index }}>
                    {label}
                  </li>
                ))}
              </ul>
            </div>
            <figcaption className="p-5 sm:p-6">
              <p className="text-lg font-extrabold text-fg">{t('help.reporting.photoTitle')}</p>
              <ul className="mt-2 grid gap-x-5 gap-y-1 text-sm text-fg sm:grid-cols-2">
                {tips.map((tip) => (
                  <li key={tip} className="flex gap-2">
                    <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" />
                    {tip}
                  </li>
                ))}
              </ul>
            </figcaption>
          </figure>
        </div>

        <div className="relative isolate overflow-hidden rounded-environment bg-warm-band px-5 py-7 ring-1 ring-border sm:px-8 sm:py-9">
          <WovenVeil />
          <h3 className="text-xl font-extrabold text-brand-deep sm:text-2xl">{t('help.reporting.lifecycleTitle')}</h3>
          <ol className="mt-6 grid gap-6 lg:grid-cols-4 lg:gap-8">
            {LIFECYCLE.map(({ key, Icon }, index) => (
              <li key={key} className="relative grid grid-cols-[2.75rem_minmax(0,1fr)] gap-4 lg:flex lg:flex-col lg:gap-3">
                {/* The route to the next stop: down on a phone, across from lg. */}
                {index < LIFECYCLE.length - 1 && (
                  <>
                    <span aria-hidden="true" className="absolute top-12 -bottom-5 left-[1.3rem] border-l-[3px] border-dashed border-accent/70 lg:hidden" />
                    <span aria-hidden="true" className="draw-x absolute top-[1.3rem] -right-7 left-14 hidden border-t-[3px] border-dashed border-accent lg:block" style={{ '--i': index + 2 }} />
                  </>
                )}
                <span aria-hidden="true" className="label-pop relative flex size-11 items-center justify-center rounded-full bg-panel text-brand-deep shadow-card ring-4 ring-warm-band" style={{ '--i': index + 1 }}>
                  <Icon size={20} strokeWidth={2.2} />
                </span>
                <div className="soft-enter" style={{ '--i': index + 1 }}>
                  <p className="font-extrabold text-brand-deep">
                    <span className="sr-only">{index + 1}. </span>
                    {t(`help.reporting.${key}Title`)}
                  </p>
                  <p className="mt-1 text-sm text-fg">{t(`help.reporting.${key}Body`)}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  )
}

/**
 * Matches as a small comparison: the lost photo, the evidence spine, the
 * found photo — the shape a reporter later sees on a real match. No scores:
 * the figures would be invented.
 */
function Matches() {
  return (
    <section id="matches" data-reveal tabIndex={-1} aria-labelledby="matches-heading" className="relative isolate scroll-mt-32 overflow-hidden bg-seafoam py-10 outline-none sm:py-14">
      <PatternVeil scale="near" />
      <RadarOrnament size={620} strength={1.6} className="-bottom-64 -left-56" />
      <Container className="flex flex-col gap-8">
        <SectionHead id="matches" title={t('help.matches.title')} lead={t('help.matches.lead')} className="max-w-3xl" />

        <div className="grid grid-cols-2 items-center gap-3 sm:gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-8">
          <MatchPhoto src={lostPhoto} label={t('help.matches.lostLabel')} tone="lost" fromX="-32px" />

          <div className="relative order-last col-span-2 md:order-none md:col-span-1">
            <span aria-hidden="true" className="draw-x absolute top-1/2 -left-8 hidden w-8 border-t-[3px] border-dashed border-accent md:block" style={{ '--i': 2 }} />
            <span aria-hidden="true" className="draw-x absolute top-1/2 -right-8 hidden w-8 border-t-[3px] border-dashed border-accent md:block" style={{ '--i': 3 }} />
            <dl className="soft-enter overflow-hidden rounded-[1.75rem] bg-panel shadow-raised" aria-label={t('help.matches.evidence')} style={{ '--i': 1 }}>
              {['score', 'visual', 'possible'].map((key, index) => (
                <div key={key} className={cn('soft-enter border-b border-border px-5 py-4 last:border-b-0', key === 'possible' && 'bg-warm-band')} style={{ '--i': index + 2 }}>
                  <dt>
                    <span className="text-lg font-extrabold text-brand-deep">{t(`help.matches.${key}Title`)}</span>
                    <span className="ml-2 text-sm font-semibold text-fg-muted">{t(`help.matches.${key}Of`)}</span>
                  </dt>
                  <dd className="mt-0.5 text-sm text-fg">{t(`help.matches.${key}Body`)}</dd>
                </div>
              ))}
            </dl>
          </div>

          <MatchPhoto src={foundPhoto} label={t('help.matches.foundLabel')} tone="found" fromX="32px" />
        </div>

        {/* What happens next: three stops on a short route, drawn in. */}
        <div className="relative mx-auto w-full max-w-3xl">
          <span aria-hidden="true" className="draw-x absolute top-[1.15rem] right-[16%] left-[16%] hidden border-t-[3px] border-dashed border-accent sm:block" style={{ '--i': 4 }} />
          <ol className="relative grid gap-4 sm:grid-cols-3 sm:gap-2">
            {tList('help.matches.flowSteps').map((step, index) => (
              <li key={step} className="label-pop flex items-center gap-3 sm:flex-col sm:gap-2 sm:text-center" style={{ '--i': index + 3 }}>
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent font-extrabold text-fg ring-4 ring-seafoam">{index + 1}</span>
                <span className="font-bold text-brand-deep">{step}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="mx-auto max-w-3xl text-center text-fg">{t('help.matches.nextBody')}</p>
      </Container>
    </section>
  )
}

function MatchPhoto({ src, label, tone, fromX }) {
  return (
    <figure className="soft-enter photo-lift relative w-full overflow-hidden rounded-[1.5rem] shadow-raised ring-4 ring-panel md:rounded-[1.75rem]" style={{ '--from-x': fromX }}>
      <img src={src} alt="" loading="lazy" className="depth-scroll aspect-square w-full object-cover object-[50%_40%] md:aspect-[4/5]" />
      <figcaption className={cn('absolute bottom-3 left-3 rounded-pill px-3 py-1 text-sm font-bold shadow-card', tone === 'lost' ? 'bg-accent-soft text-lost' : 'bg-brand-soft text-brand-deep')}>
        {label}
      </figcaption>
    </figure>
  )
}

/**
 * Verification and safety, asymmetric: the heading and a lighter inset with
 * how verification works, then the dominant checklist — four numbered rules.
 */
function SafetyBand() {
  return (
    <section data-reveal aria-labelledby="verification-heading" className="relative isolate overflow-hidden bg-brand-deep py-10 text-fg-inverted sm:py-14">
      <svg aria-hidden="true" viewBox="0 0 1440 300" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-32 w-full">
        <path d="M0 220C260 170 520 250 780 210S1240 150 1440 190V300H0Z" className="fill-brand/40" />
      </svg>
      <RadarOrnament tone="amber" size={680} strength={2.6} className="-top-56 -right-56" />
      <Container className="grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-12">
        <div id="verification" tabIndex={-1} className="flex scroll-mt-32 flex-col gap-6 outline-none">
          <SectionHead id="verification" tone="dark" title={t('help.verification.title')} lead={t('help.verification.lead')} />
          <dl className="soft-enter flex flex-col gap-4 rounded-[1.75rem] bg-warm-band p-6 text-fg shadow-raised" style={{ '--i': 1, '--from-x': '-24px' }}>
            {['proof', 'who'].map((key) => (
              <div key={key}>
                <dt className="font-extrabold text-brand-deep">{t(`help.verification.${key}Title`)}</dt>
                <dd className="mt-1">{t(`help.verification.${key}Body`)}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div id="safety" tabIndex={-1} className="scroll-mt-32 outline-none lg:border-l lg:border-seafoam/20 lg:pl-12">
          <h2 className="text-[1.75rem] leading-tight font-extrabold tracking-tight sm:text-[2.1rem]">{t('help.safety.title')}</h2>
          <p className="mt-1 text-seafoam">{t('help.safety.lead')}</p>
          <ol className="mt-6 flex flex-col gap-5">
            {SAFETY_RULES.map((key, index) => (
              <li key={key} className="soft-enter grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3" style={{ '--i': index + 2 }}>
                <span aria-hidden="true" className="text-[2.4rem] leading-none font-extrabold text-accent tabular-nums">{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <p className="text-lg font-bold">{t(`help.safety.rules.${key}`)}</p>
                  <p className="text-seafoam">{t(`help.safety.rules.${key}Body`)}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 border-t border-seafoam/20 pt-4 text-sm text-seafoam">{t('help.safety.custody')}</p>
        </div>
      </Container>
    </section>
  )
}

/** Privacy facts beside the flag note and the account notes. */
function PrivacyAndAccount() {
  const facts = tList('help.privacy.facts')
  return (
    <section id="privacy" data-reveal tabIndex={-1} aria-labelledby="privacy-heading" className="relative isolate scroll-mt-32 overflow-hidden bg-surface py-10 outline-none sm:py-14">
      <PatternVeil className="opacity-60" />
      <RouteOrnament size={560} strength={1.6} className="-bottom-10 -left-40" />
      <Container className="grid gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-12">
        <div>
          <SectionHead id="privacy" title={t('help.privacy.title')} />
          <ul className="mt-5 flex flex-col divide-y divide-border border-y border-border">
            {facts.map((fact) => (
              <li key={fact} className="flex gap-3 py-3 text-fg">
                <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-brand" />
                {fact}
              </li>
            ))}
          </ul>
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1">
            <Link to="/privacy" className="font-bold text-brand-hover underline underline-offset-4">{t('help.privacy.privacyLink')}</Link>
            <Link to="/disclaimer" className="font-bold text-brand-hover underline underline-offset-4">{t('help.privacy.disclaimerLink')}</Link>
          </p>
        </div>
        <div className="flex flex-col gap-5 self-start">
          <div className="rounded-[1.75rem] bg-accent-soft p-6 ring-1 ring-accent/30">
            <h3 className="text-xl font-extrabold text-fg">{t('help.privacy.flagTitle')}</h3>
            <p className="mt-2 text-fg">{t('help.privacy.flagBody')}</p>
          </div>
          <div id="account" tabIndex={-1} className="scroll-mt-32 rounded-[1.75rem] bg-warm-band p-6 outline-none ring-1 ring-border">
            <h3 id="account-heading" className="text-xl font-extrabold text-brand-deep">{t('help.account.title')}</h3>
            <dl className="mt-3 flex flex-col gap-3 text-sm">
              {['reports', 'locked'].map((key) => (
                <div key={key}>
                  <dt className="font-bold text-fg">{t(`help.account.${key}Title`)}</dt>
                  <dd className="mt-0.5 text-fg">{fill(t(`help.account.${key}Body`))}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </Container>
    </section>
  )
}

/** Questions as ruled rows on one surface per group: native details, no cards. */
function QuestionRows({ items }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-[1.5rem] bg-panel shadow-card ring-1 ring-black/5">
      {items.map((faq) => (
        <li key={faq.q}>
          <details className="group">
            <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 font-bold text-fg hover:bg-surface [&::-webkit-details-marker]:hidden">
              {faq.q}
              <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-brand transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <p className="px-5 pb-5 text-fg">{faq.a}</p>
          </details>
        </li>
      ))}
    </ul>
  )
}

/** A narrow category index beside the questions from lg; stacked groups on a phone. */
function Questions({ questions }) {
  return (
    <section id="questions" data-reveal tabIndex={-1} aria-labelledby="questions-heading" className="relative isolate scroll-mt-32 border-t border-border bg-warm-band py-10 outline-none sm:py-14">
      <WovenVeil />
      <Container className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-12">
        <div className="lg:sticky lg:top-40 lg:self-start">
          <SectionHead id="questions" title={t('help.faq.title')} />
          <ul className="mt-4 hidden flex-col gap-1 lg:flex">
            {FAQ_GROUPS.map((group) => (
              <li key={group}>
                <a href={`#faq-${group}`} className="block rounded-pill px-3 py-1.5 font-bold text-brand-deep hover:bg-panel">
                  {t(`help.faq.groups.${group}.title`)}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-6">
          {FAQ_GROUPS.map((group) => (
            <div key={group} id={`faq-${group}`} className="flex scroll-mt-40 flex-col gap-2.5">
              <h3 className="text-lg font-extrabold text-brand-deep">{t(`help.faq.groups.${group}.title`)}</h3>
              <QuestionRows items={questions.filter((item) => item.group === group)} />
            </div>
          ))}
        </div>
      </Container>
    </section>
  )
}

function Closing({ signedIn }) {
  return (
    <section data-reveal aria-labelledby="closing-heading" className="bg-warm-band pb-10 sm:pb-12">
      <Container>
        <div className="relative isolate flex flex-col gap-5 overflow-hidden rounded-environment bg-seafoam p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <PatternVeil scale="near" fade={false} className="opacity-80" />
          <RadarOrnament size={460} strength={2} className="-top-40 -right-24" />
          <div className="max-w-xl">
            <h2 id="closing-heading" className="text-[1.75rem] font-extrabold tracking-tight text-brand-deep">{t('help.closing.title')}</h2>
            <p className="mt-1 text-fg">{t('help.closing.body')}</p>
            <Link to="/about" className="mt-3 inline-flex items-center gap-1.5 font-bold text-brand-hover underline underline-offset-4">
              {t('help.closing.learnMore')}
            </Link>
          </div>
          <TaskActions signedIn={signedIn} />
        </div>
      </Container>
    </section>
  )
}
