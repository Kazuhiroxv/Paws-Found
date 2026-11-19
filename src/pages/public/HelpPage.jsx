import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ChevronDown, Search, X } from 'lucide-react'
import helpHero from '@/assets/img-033-help-hero.webp'
import lostPhoto from '@/assets/pet-001-milo-1.jpg'
import foundPhoto from '@/assets/pet-002-dog.jpg'
import { Container } from '@/components/ui'
import { PROJECT_ADMINISTRATOR_NAME, PROJECT_CONTACT_EMAIL } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { useHashScroll } from '@/hooks/useHashScroll'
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
  const { data: viewer } = useAsync(userService.getCurrentUser)
  const [query, setQuery] = useState('')
  const placeholder = useSearchPlaceholder()
  const needle = query.trim().toLowerCase()
  const questions = allQuestions()
  const shown = needle ? questions.filter((item) => `${item.q} ${item.a}`.toLowerCase().includes(needle)) : questions

  return (
    <div className="-my-8 flex flex-col">
      <Opening
        query={query}
        onQuery={setQuery}
        placeholder={placeholder}
        resultLine={needle ? (shown.length ? t('help.resultsMatch', { count: shown.length, query }) : t('help.resultsNone', { query })) : ''}
        signedIn={Boolean(viewer)}
      />
      <TopicRail />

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
          <Link to={task.to} className={cn('inline-flex min-h-11 items-center gap-2 rounded-pill px-4 py-2 text-sm font-bold shadow-card transition-colors', task.tone)}>
            {t(`help.tasks.${task.key}`)}
            <ArrowRight size={15} aria-hidden="true" />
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
          className="absolute inset-0 -z-10 hidden size-full object-cover object-[70%_45%] lg:block"
        />
      </picture>
      <Container className="relative flex flex-col gap-5 pt-9 pb-8 sm:pt-12 lg:min-h-[30rem] lg:justify-center lg:pb-14 xl:min-h-[33rem]">
        <div className="flex max-w-xl flex-col gap-3 lg:max-w-[42%]">
          <title>{`${t('help.title')} · Paws&Found`}</title>
          <h1 className="text-[2.4rem] leading-[1.03] font-extrabold tracking-[-0.03em] text-brand-deep sm:text-[3.4rem]">{t('help.title')}</h1>
          <p className="text-lg text-fg">{t('help.lead')}</p>
        </div>

        <div className="flex max-w-xl flex-col gap-1.5 lg:max-w-[42%]">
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

        <TaskActions signedIn={signedIn} className="max-w-xl lg:max-w-[46%]" />

        {/* Phones and tablets: the photograph after the tools, cropped to the pair. */}
        <img src={helpHero} alt="" loading="lazy" className="aspect-[16/9] w-full rounded-[1.75rem] object-cover object-[78%_50%] sm:aspect-[21/9] lg:hidden" />
      </Container>
    </section>
  )
}

/** One line of topics continuing the opening; scrolls sideways on a phone. */
function TopicRail() {
  return (
    <nav aria-label={t('help.topicsLabel')} className="sticky top-[72px] z-20 border-y border-brand/10 bg-seafoam/95 backdrop-blur-sm">
      <Container>
        <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 py-2 [scrollbar-width:none] sm:mx-0 sm:justify-center sm:px-0 lg:gap-3">
          {RAIL.map((id) => (
            <li key={id} className="shrink-0">
              <a href={`#${id}`} className="inline-flex min-h-10 items-center rounded-pill px-3.5 text-sm font-bold whitespace-nowrap text-brand-deep hover:bg-panel focus-visible:bg-panel">
                {t(`help.rail.${id}`)}
              </a>
            </li>
          ))}
        </ul>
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

/**
 * Reporting: Lost and Found guidance and four short ruled notes on the left;
 * on the right the dominant image — a real photo with the four things a useful
 * photo shows labelled on it. The labels are a list, read in order; from sm
 * they sit over the photo's corners.
 */
function Reporting() {
  const labels = tList('help.reporting.photoLabels')
  const tips = tList('help.reporting.photoTips')
  return (
    <section id="reporting" tabIndex={-1} aria-labelledby="reporting-heading" className="scroll-mt-32 bg-surface py-10 outline-none sm:py-14">
      <Container className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,6fr)] lg:gap-12">
        <div className="flex flex-col gap-6">
          <SectionHead id="reporting" title={t('help.reporting.title')} lead={t('help.reporting.lead')} />
          <div className="grid gap-4 sm:grid-cols-2">
            {['lost', 'found'].map((key) => (
              <div key={key} className={cn('rounded-[1.25rem] border-l-4 bg-warm-band p-4', key === 'lost' ? 'border-lost' : 'border-found')}>
                <h3 className="text-xl font-extrabold text-fg">{t(`help.reporting.${key}Title`)}</h3>
                <p className="mt-1 text-[0.95rem] text-fg">{t(`help.reporting.${key}Body`)}</p>
              </div>
            ))}
          </div>
          {/* Four short notes, ruled, two by two. */}
          <dl className="grid border-t border-border sm:grid-cols-2">
            {['location', 'review', 'revisions', 'drafts'].map((key, index) => (
              <div key={key} className={cn('border-b border-border py-3 sm:pr-5', index % 2 === 1 && 'sm:border-l sm:pr-0 sm:pl-5')}>
                <dt className="font-bold text-brand-deep">{t(`help.reporting.${key}Title`)}</dt>
                <dd className="mt-0.5 text-sm text-fg">{t(`help.reporting.${key}Body`)}</dd>
              </div>
            ))}
          </dl>
        </div>

        <figure className="self-start overflow-hidden rounded-[2rem] bg-warm-band shadow-raised">
          <div className="relative">
            <img src={lostPhoto} alt={t('help.reporting.photoAlt')} loading="lazy" className="aspect-[4/3] w-full object-cover" />
            <ul className="flex flex-wrap gap-1.5 px-4 pt-4 sm:contents">
              {labels.map((label, index) => (
                <li key={label} className={cn('rounded-[0.8rem] bg-panel/95 px-3 py-1.5 text-sm font-bold text-fg shadow-card sm:absolute', LABEL_SPOTS[index])}>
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
    <section id="matches" tabIndex={-1} aria-labelledby="matches-heading" className="relative isolate scroll-mt-32 overflow-hidden bg-seafoam py-10 outline-none sm:py-14">
      <Container className="flex flex-col gap-8">
        <SectionHead id="matches" title={t('help.matches.title')} lead={t('help.matches.lead')} className="max-w-3xl" />

        <div className="grid grid-cols-2 items-center gap-3 sm:gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-8">
          <MatchPhoto src={lostPhoto} label={t('help.matches.lostLabel')} tone="lost" />

          <div className="relative order-last col-span-2 md:order-none md:col-span-1">
            <span aria-hidden="true" className="absolute top-1/2 -left-8 hidden w-8 border-t-[3px] border-dashed border-accent md:block" />
            <span aria-hidden="true" className="absolute top-1/2 -right-8 hidden w-8 border-t-[3px] border-dashed border-accent md:block" />
            <dl className="overflow-hidden rounded-[1.75rem] bg-panel shadow-raised" aria-label={t('help.matches.evidence')}>
              {['score', 'visual', 'possible'].map((key) => (
                <div key={key} className={cn('border-b border-border px-5 py-4 last:border-b-0', key === 'possible' && 'bg-warm-band')}>
                  <dt>
                    <span className="text-lg font-extrabold text-brand-deep">{t(`help.matches.${key}Title`)}</span>
                    <span className="ml-2 text-sm font-semibold text-fg-muted">{t(`help.matches.${key}Of`)}</span>
                  </dt>
                  <dd className="mt-0.5 text-sm text-fg">{t(`help.matches.${key}Body`)}</dd>
                </div>
              ))}
            </dl>
          </div>

          <MatchPhoto src={foundPhoto} label={t('help.matches.foundLabel')} tone="found" />
        </div>

        {/* What happens next, as three steps in a row. */}
        <ol className="flex flex-col gap-2 text-sm font-bold text-brand-deep sm:flex-row sm:items-center sm:justify-center sm:gap-3">
          {tList('help.matches.flowSteps').map((step, index, steps) => (
            <li key={step} className="flex items-center gap-3">
              <span className="flex items-center gap-2 rounded-pill bg-panel px-3.5 py-2 shadow-card">
                <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-full bg-accent text-xs text-fg">{index + 1}</span>
                {step}
              </span>
              {index < steps.length - 1 && <ArrowRight size={16} className="hidden shrink-0 text-brand sm:block" aria-hidden="true" />}
            </li>
          ))}
        </ol>
        <p className="mx-auto max-w-3xl text-center text-fg">{t('help.matches.nextBody')}</p>
      </Container>
    </section>
  )
}

function MatchPhoto({ src, label, tone }) {
  return (
    <figure className="relative w-full overflow-hidden rounded-[1.5rem] shadow-raised ring-4 ring-panel md:rounded-[1.75rem]">
      <img src={src} alt="" loading="lazy" className="aspect-square w-full object-cover object-[50%_40%] md:aspect-[4/5]" />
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
    <section aria-labelledby="verification-heading" className="relative isolate overflow-hidden bg-brand-deep py-10 text-fg-inverted sm:py-14">
      <svg aria-hidden="true" viewBox="0 0 1440 300" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-32 w-full">
        <path d="M0 220C260 170 520 250 780 210S1240 150 1440 190V300H0Z" className="fill-brand/40" />
      </svg>
      <Container className="grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-12">
        <div id="verification" tabIndex={-1} className="flex scroll-mt-32 flex-col gap-6 outline-none">
          <SectionHead id="verification" tone="dark" title={t('help.verification.title')} lead={t('help.verification.lead')} />
          <dl className="flex flex-col gap-4 rounded-[1.75rem] bg-warm-band p-6 text-fg shadow-raised">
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
              <li key={key} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3">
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
    <section id="privacy" tabIndex={-1} aria-labelledby="privacy-heading" className="scroll-mt-32 bg-surface py-10 outline-none sm:py-14">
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
    <section id="questions" tabIndex={-1} aria-labelledby="questions-heading" className="scroll-mt-32 border-t border-border bg-warm-band py-10 outline-none sm:py-14">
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
    <section aria-labelledby="closing-heading" className="bg-warm-band pb-10 sm:pb-12">
      <Container>
        <div className="flex flex-col gap-5 rounded-[2rem] bg-seafoam p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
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
