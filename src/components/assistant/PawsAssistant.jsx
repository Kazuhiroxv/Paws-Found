import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, MessageCircleHeart, Send, X } from 'lucide-react'
import { PROJECT_ADMINISTRATOR_NAME, PROJECT_CONTACT_EMAIL, PUBLICATION_STATUSES, PUBLICATION_STATUS_LABELS, REPORT_STATUS_LABELS, speciesLabel } from '@/constants'
import { useAiMode } from '@/hooks/useAiMode'
import { aiService, petService, userService } from '@/services'
import { closestPassages, helpPassages } from '@/pages/public/helpPassages'
import { cn } from '@/utils/cn'
import { getLanguage, t } from '@/i18n'
import { exploreLink, intentOf } from './assistantIntent'

const fill = (text) => text.replace('{name}', PROJECT_ADMINISTRATOR_NAME).replace('{email}', PROJECT_CONTACT_EMAIL)

/**
 * The Paws&Found assistant (V2, 3 Dec 2026; D17): a chat on every public and
 * customer page.
 *
 * It routes each message with plain word rules (assistantIntent.js) to a part
 * of the site that already answers it: the Help assistant (AI-written from
 * Help's own text when live), search by meaning (Explore's filters), the
 * person's own cases (signed in only, never anyone else's), or the report
 * forms. It never confirms a match, an owner or an identity; that is a Pet
 * Coordinator's decision, and it says so.
 *
 * Not modal: the page stays usable. Escape closes it and focus goes back to
 * the button.
 */
export function PawsAssistant() {
  const aiMode = useAiMode()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState(() => [{ from: 'bot', text: t('assistant.hello'), chips: true }])
  const inputRef = useRef(null)
  const buttonRef = useRef(null)
  const endRef = useRef(null)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, open])

  const close = () => {
    setOpen(false)
    buttonRef.current?.focus()
  }

  const say = (reply) => setMessages((current) => [...current, { from: 'bot', ...reply }])

  const answer = async (text) => {
    const intent = intentOf(text)
    if (intent === 'status') return statusReply()
    if (intent === 'lost') {
      return { text: t('assistant.lost'), actions: [{ to: '/report/lost', label: t('nav.reportLost') }, { to: '/explore?type=found', label: t('assistant.searchFound') }] }
    }
    if (intent === 'found') {
      return { text: t('assistant.found'), actions: [{ to: '/report/found', label: t('nav.reportFound') }, { to: '/explore?type=lost', label: t('assistant.searchLost') }] }
    }
    if (intent === 'search') return searchReply(text)
    return helpReply(text)
  }

  const statusReply = async () => {
    const user = await userService.getCurrentUser().catch(() => null)
    if (!user) return { text: t('assistant.signInFirst'), actions: [{ to: '/login', label: t('shell.navbar.signIn') }] }
    const reports = (await petService.getReportsByUser(user.id)).slice(0, 4)
    if (reports.length === 0) {
      return { text: t('assistant.noReports'), actions: [{ to: '/report/lost', label: t('nav.reportLost') }, { to: '/report/found', label: t('nav.reportFound') }] }
    }
    return {
      text: t('assistant.yourReports'),
      actions: reports.map((report) => ({
        to: `/pet/${report.id}`,
        label: `${report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })}: ${
          report.publicationStatus === PUBLICATION_STATUSES.PUBLISHED ? REPORT_STATUS_LABELS[report.status] : PUBLICATION_STATUS_LABELS[report.publicationStatus]
        }`,
      })),
      note: t('assistant.coordinatorDecides'),
    }
  }

  const searchReply = async (text) => {
    if (aiMode === 'off') return helpReply(text)
    const { basis, filters } = await aiService.searchByMeaning(text)
    const read = [filters.report_type, filters.species, filters.size, filters.color, filters.city, filters.keyword].filter(Boolean)
    if (read.length === 0) return helpReply(text)
    const { total } = await petService.getReportsPage({
      reportType: filters.report_type ?? '', species: filters.species ?? '', size: filters.size ?? '',
      color: filters.color ?? '', city: filters.city ?? '', text: filters.keyword ?? '', perPage: 1,
    })
    return {
      text: t(basis === 'ai' ? 'assistant.searchAi' : 'assistant.searchRules', { read: read.join(' · '), count: total }),
      actions: [{ to: exploreLink(filters), label: t('assistant.showThem', { count: total }) }],
    }
  }

  // What the assistant can do, offered whenever an answer has no link of its own.
  const nextSteps = [
    { to: '/report/lost', label: t('nav.reportLost') },
    { to: '/report/found', label: t('nav.reportFound') },
    { to: '/explore', label: t('assistant.browse') },
    { to: '/help', label: t('assistant.openHelp') },
  ]

  const helpReply = async (text) => {
    const passages = closestPassages(text, helpPassages(fill))
    const links = (ids) => passages.filter((passage) => ids.includes(passage.id)).map((passage) => ({ to: `/help${passage.href}`, label: passage.title }))
    if (aiMode !== 'off') {
      // general: a pet question Help does not answer gets labelled general advice (D17).
      const result = await aiService.askHelp(text, getLanguage(), passages.map(({ id, title, text: body }) => ({ id, title, text: body })), true).catch(() => null)
      if (result?.basis === 'ai' && result.answer) {
        if (result.kind === 'general') return { text: result.answer, actions: nextSteps, note: t('assistant.generalNote') }
        if (result.kind === 'off_topic' || result.kind === 'not_covered') return { text: result.answer, actions: nextSteps }
        return { text: result.answer, actions: links(result.sources), note: t('assistant.aiNote') }
      }
    }
    if (passages.length === 0) return { text: t('assistant.notCovered'), actions: nextSteps }
    const top = passages.slice(0, 2)
    return { text: `${top[0].text}`, actions: links(top.map((passage) => passage.id)), note: t('assistant.fromHelp') }
  }

  const send = async (text) => {
    const message = text.trim()
    if (!message || busy) return
    setMessages((current) => [...current, { from: 'me', text: message }])
    setDraft('')
    setBusy(true)
    try {
      say(await answer(message))
    } catch {
      say({ text: t('assistant.failed'), actions: [{ to: '/help', label: t('assistant.openHelp') }] })
    } finally {
      setBusy(false)
    }
  }

  const chips = [
    t('assistant.chip.status'),
    t('assistant.chip.lost'),
    t('assistant.chip.found'),
    t('assistant.chip.matching'),
  ]

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-controls="paws-assistant"
        className="fixed right-4 bottom-4 z-40 inline-flex min-h-12 items-center gap-2 rounded-pill bg-brand-deep px-4 font-bold text-fg-inverted shadow-raised ring-4 ring-white/70 transition hover:bg-brand-hover sm:right-6 sm:bottom-6 print:hidden"
      >
        {open ? <X size={20} aria-hidden="true" /> : <MessageCircleHeart size={20} aria-hidden="true" />}
        <span className={cn(open && 'sr-only sm:not-sr-only')}>{open ? t('assistant.close') : t('assistant.open')}</span>
      </button>

      {open && (
        <section
          id="paws-assistant"
          aria-label={t('assistant.title')}
          onKeyDown={(event) => { if (event.key === 'Escape') close() }}
          className="fixed inset-x-2 bottom-20 z-40 flex max-h-[min(34rem,calc(100dvh-7rem))] flex-col overflow-hidden rounded-environment bg-panel shadow-raised ring-1 ring-black/10 sm:inset-x-auto sm:right-6 sm:bottom-24 sm:w-[24rem] print:hidden"
        >
          <header className="flex items-center gap-3 bg-brand-deep px-4 py-3 text-fg-inverted">
            <span className="flex size-9 items-center justify-center rounded-full bg-accent text-fg">
              <MessageCircleHeart size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-bold">{t('assistant.title')}</h2>
              <p className="text-xs text-seafoam">{aiMode === 'live' ? t('assistant.modeLive') : t('assistant.modeRules')}</p>
            </div>
          </header>

          <ol aria-live="polite" className="flex flex-1 flex-col gap-3 overflow-y-auto bg-surface px-3 py-4">
            {messages.map((message, index) => (
              <li key={index} className={cn('flex flex-col gap-2', message.from === 'me' ? 'items-end' : 'items-start')}>
                <p className={cn('max-w-[88%] rounded-card px-3.5 py-2.5 text-sm whitespace-pre-line', message.from === 'me' ? 'bg-brand-deep text-fg-inverted' : 'bg-panel text-fg ring-1 ring-border')}>
                  <span className="sr-only">{message.from === 'me' ? t('assistant.you') : t('assistant.title')}: </span>
                  {message.text}
                </p>
                {message.actions?.length > 0 && (
                  <div className="flex max-w-[92%] flex-col gap-1.5">
                    {message.actions.map((action) => (
                      <Link key={action.to + action.label} to={action.to} className="inline-flex min-h-9 items-center justify-between gap-2 rounded-control bg-seafoam px-3 text-sm font-semibold text-brand-deep hover:bg-brand hover:text-fg-inverted">
                        {action.label}
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                )}
                {message.note && <p className="max-w-[88%] text-xs text-fg-muted">{message.note}</p>}
                {message.chips && (
                  <div className="flex flex-wrap gap-1.5">
                    {chips.map((chip) => (
                      <button key={chip} type="button" onClick={() => send(chip)} className="min-h-8 rounded-pill bg-panel px-3 text-xs font-semibold text-brand-deep ring-1 ring-brand/30 hover:bg-seafoam">
                        {chip}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
            {busy && <li className="text-xs text-fg-muted">{t('assistant.thinking')}</li>}
            <li ref={endRef} aria-hidden="true" />
          </ol>

          <form onSubmit={(event) => { event.preventDefault(); send(draft) }} className="flex items-center gap-2 border-t border-border bg-panel p-2.5">
            <label htmlFor="paws-assistant-input" className="sr-only">{t('assistant.inputLabel')}</label>
            <input
              id="paws-assistant-input"
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={300}
              placeholder={t('assistant.placeholder')}
              className="h-11 min-w-0 flex-1 rounded-control bg-surface px-3 text-sm text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-brand"
            />
            <button type="submit" disabled={busy || !draft.trim()} aria-label={t('assistant.send')} className="inline-flex size-11 shrink-0 items-center justify-center rounded-control bg-accent text-fg hover:bg-accent-hover disabled:opacity-50">
              <Send size={18} aria-hidden="true" />
            </button>
          </form>
        </section>
      )}
    </>
  )
}
