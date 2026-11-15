import { useState } from 'react'
import { MessageSquareText } from 'lucide-react'
import { Button, Card, CardBody, CardHeader, Input } from '@/components/ui'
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
    <Card className="print:hidden" data-ask-paws-data>
      <CardHeader titleAs="h2" title={
        <span className="flex items-center gap-2"><MessageSquareText size={18} className="text-brand" aria-hidden="true" />{t('ask.title')}</span>
      } />
      <CardBody className="flex flex-col gap-3">
        <p className="text-sm text-fg-muted">{t('ask.intro')}</p>
        <form onSubmit={ask} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <Input label={t('ask.label')} value={question} maxLength={300}
              placeholder={t('ask.placeholder')} onChange={(event) => setQuestion(event.target.value)} />
          </div>
          <Button type="submit" disabled={busy || !question.trim()}>{busy ? t('ask.working') : t('ask.submit')}</Button>
        </form>
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((key) => (
            <button key={key} type="button" className="rounded-pill border border-border px-3 py-1 text-xs text-fg hover:bg-surface-muted"
              onClick={() => setQuestion(t(key))}>{t(key)}</button>
          ))}
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {answer && (
          <div className="flex flex-col gap-2 rounded-control border border-border bg-surface-alt p-3" aria-live="polite">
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
      </CardBody>
    </Card>
  )
}
