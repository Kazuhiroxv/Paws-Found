import { useState } from 'react'
import { ArrowRight, MessageCircleQuestion, Sparkles } from 'lucide-react'
import { aiService } from '@/services'
import { useAiMode } from '@/hooks/useAiMode'
import { cn } from '@/utils/cn'
import { getLanguage, t } from '@/i18n'
import { closestPassages, helpPassages } from './helpPassages'

/**
 * The Help assistant, under the search results (V2, 24 Nov 2026).
 *
 * Asked only when the visitor presses the button, never on each keystroke.
 * The page picks the closest Help passages itself (word overlap) and sends
 * them with the question. With live AI the server writes a short answer from
 * those passages and names the ones it used; otherwise (test mode, or the
 * model failed) the closest passages are shown as they are. Either way every
 * answer links to the part of Help it came from, and an AI-written answer
 * says so.
 *
 * Not offered when AI is off: the search above still works.
 *
 * @param {Object} props
 * @param {string} props.question  The search box's text.
 * @param {(text: string) => string} props.fill  Fills {name} and {email} in the account text.
 * @param {(href: string) => void} props.onOpen  Leaves the search and goes to a section.
 */
export function HelpAssistant({ question, fill, onOpen }) {
  const aiMode = useAiMode()
  const [state, setState] = useState({ status: 'idle', asked: '', result: null, passages: [] })
  if (aiMode === 'off') return null

  const ask = async () => {
    const passages = closestPassages(question, helpPassages(fill))
    if (passages.length === 0) {
      setState({ status: 'none', asked: question, result: null, passages })
      return
    }
    setState({ status: 'asking', asked: question, result: null, passages })
    try {
      const result = await aiService.askHelp(
        question,
        getLanguage(),
        passages.map(({ id, title, text }) => ({ id, title, text })),
      )
      setState({ status: 'done', asked: question, result, passages })
    } catch {
      setState({ status: 'error', asked: question, result: null, passages })
    }
  }

  const stale = state.status !== 'idle' && state.asked !== question
  const byId = Object.fromEntries(state.passages.map((passage) => [passage.id, passage]))
  const sources = (state.result?.sources ?? []).map((id) => byId[id]).filter(Boolean)
  const isAi = state.result?.basis === 'ai'

  return (
    <section aria-labelledby="assistant-heading" className="rounded-card bg-panel p-5 shadow-card ring-1 ring-border sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="assistant-heading" className="flex items-center gap-2 text-lg font-extrabold text-brand-deep">
          <MessageCircleQuestion size={20} aria-hidden="true" />
          {t('help.assistant.title')}
        </h2>
        <button
          type="button"
          onClick={ask}
          disabled={state.status === 'asking'}
          className="inline-flex min-h-10 items-center gap-2 rounded-pill bg-brand-deep px-4 text-sm font-bold text-fg-inverted transition-colors hover:bg-brand-hover disabled:opacity-60"
        >
          {state.status === 'asking' ? t('help.assistant.asking') : stale || state.status === 'idle' ? t('help.assistant.ask') : t('help.assistant.askAgain')}
        </button>
      </div>
      <p className="mt-1 text-sm text-fg-muted">{t('help.assistant.lead')}</p>

      <div aria-live="polite" className={cn('mt-4 flex flex-col gap-3', stale && 'opacity-60')}>
        {state.status === 'none' && <p className="text-fg">{t('help.assistant.noMatch')}</p>}
        {state.status === 'error' && <p className="text-fg">{t('help.assistant.error')}</p>}
        {state.status === 'done' && (
          <>
            {isAi ? (
              <div className="rounded-control bg-seafoam p-4">
                <p className="flex items-center gap-1.5 text-sm font-bold text-brand-deep">
                  <Sparkles size={15} aria-hidden="true" />
                  {t('help.assistant.aiTitle')}
                </p>
                <p className="mt-1 text-fg">{state.result.answer}</p>
                <p className="mt-2 text-sm text-fg-muted">{t('help.assistant.aiNote')}</p>
              </div>
            ) : (
              <p className="text-sm font-bold text-brand-deep">{t('help.assistant.searchTitle')}</p>
            )}
            {sources.length > 0 && (
              <ul className="flex flex-col gap-2">
                {sources.map((passage) => (
                  <li key={passage.id} className="rounded-control border border-border p-3">
                    <p className="font-bold text-fg">{passage.title}</p>
                    {!isAi && <p className="mt-0.5 line-clamp-3 text-sm text-fg">{passage.text}</p>}
                    <button
                      type="button"
                      onClick={() => onOpen(passage.href)}
                      className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-brand-hover underline underline-offset-4"
                    >
                      {t('help.assistant.open')}
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  )
}
