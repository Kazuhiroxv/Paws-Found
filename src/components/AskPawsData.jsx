import { useState } from 'react'
import { MessageSquareText } from 'lucide-react'
import { Button, Input } from '@/components/ui'
import { aiService } from '@/services'
import { formatDate } from '@/utils/date'
import { errorText } from '@/i18n/apiErrors'
import { t } from '@/i18n'

const EXAMPLES = ['ask.example.filed', 'ask.example.recovery', 'ask.example.cities', 'ask.example.queue']

/**
 * Ask Paws Data (V2 Phase 3G), at the top of the Reporting Center.
 *
 * The answer always comes with the facts it was built from — the same
 * numbers the sections below show — and says how the question was read and
 * who wrote the sentence. Questions about people, contacts or exact places
 * are declined; "why" questions get the numbers and a plain note that the
 * data does not record causes.
 */
export function AskPawsData() {
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState(null)
  const [error, setError] = useState(null)

  const ask = async (event) => {
    event.preventDefault()
    if (!question.trim()) return
    setBusy(true)
    setError(null)
    try {
      setAnswer(await aiService.ask(question.trim()))
    } catch (failure) {
      setError(t('ask.failed', { message: errorText(failure) }))
    } finally {
      setBusy(false)
    }
  }

  return (
    // An analytical assistant beside the figures (Admin Control Center,
    // 2026-11-18): a panel with a question, the reading and the facts — not a
    // chat. The page's date controls do not apply; each answer states its own.
    <section aria-labelledby="ask-heading" className="flex flex-col gap-3 rounded-[1.5rem] bg-brand-deep p-5 text-fg-inverted shadow-card print:hidden 2xl:sticky 2xl:top-6" data-ask-paws-data>
        <h2 id="ask-heading" className="flex items-center gap-2 text-lg font-bold">
          <MessageSquareText size={19} className="text-seafoam" aria-hidden="true" />
          {t('ask.title')}
        </h2>
        <p className="text-sm text-seafoam">{t('ask.intro')}</p>
        <div className="rounded-[1.1rem] bg-panel p-3 text-fg">
        <form onSubmit={ask} className="flex flex-col gap-2" aria-busy={busy}>
          <div className="min-w-0">
            <Input label={t('ask.label')} value={question} maxLength={300}
              placeholder={t('ask.placeholder')} onChange={(event) => setQuestion(event.target.value)} />
          </div>
          <Button type="submit" className="self-start rounded-pill" disabled={busy || !question.trim()}>{busy ? t('ask.working') : t('ask.submit')}</Button>
        </form>
        </div>
        <div role="group" aria-label={t('ask.examples')} className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((key) => (
            <button key={key} type="button" className="rounded-pill bg-fg-inverted/10 px-3 py-1 text-left text-xs text-fg-inverted hover:bg-fg-inverted/20"
              onClick={() => setQuestion(t(key))}>{t(key)}</button>
          ))}
        </div>
        {error && <p role="alert" className="rounded-control bg-accent-soft px-3 py-2 text-sm text-fg">{error}</p>}
        {answer && (
          <div className="flex flex-col gap-2 rounded-[1.1rem] bg-panel p-4 text-fg" aria-live="polite">
            {/* Plain text from the server; never rendered as HTML. */}
            <p lang="en" className="text-sm text-fg">{answer.answer}</p>
            {answer.declined === null && (
              <>
                <p className="text-xs text-fg-muted">
                  {t('ask.readAs', { what: answer.function_description, from: formatDate(answer.range.from), to: formatDate(answer.range.to) })}
                  {' · '}{t(`ask.source.${answer.route_source}`)}{' · '}{t(`ask.phrase.${answer.phrase_source}`)}
                </p>
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">{t('ask.factsCaption')}</caption>
                  <thead><tr><th className="font-normal text-fg-muted">{t('ask.fact')}</th><th className="text-right font-normal text-fg-muted">{t('ask.value')}</th></tr></thead>
                  <tbody>
                    {answer.facts.map((fact) => (
                      <tr key={fact.label} className="border-t border-border">
                        <td lang="en" className="py-1 text-fg">{fact.label}</td>
                        <td className="py-1 text-right text-fg tabular-nums">{fact.value}{fact.unit === '%' ? '%' : fact.unit ? ` ${fact.unit}` : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </div>
        )}
    </section>
  )
}
