import { useState } from 'react'
import { Sparkles, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui'
import { PET_SIZE_LABELS, colourLabel, speciesLabel } from '@/constants'
import { aiService } from '@/services'
import { formatDate } from '@/utils/date'
import { cn } from '@/utils/cn'
import { errorText } from '@/i18n/apiErrors'
import { t } from '@/i18n'
import { aiProviderName } from '@/hooks/useAiMode'

/** Free text an AI might have read off a photo (a phone number, a link). */
const FREE_TEXT = ['distinctiveMarkings', 'locationLabel', 'description']

/** The form fields a suggestion may fill, in the order they are listed. */
const FIELDS = ['species', 'primaryColor', 'secondaryColor', 'size', 'distinctiveMarkings',
  'incidentDate', 'incidentTime', 'locationLabel', 'description']

/**
 * The report assistant, offered where it helps (Guided Journey, 2026-11-16):
 * on the Photos step it reads the main photo; on the Story step it reads what
 * the reporter wrote. Replaces the panel that had its own photo picker and
 * text box (V2 Phase 3B, 3D, 3E); the rules are the same:
 *
 *   * nothing happens until the reporter asks;
 *   * every suggestion says where it came from, and what it would replace;
 *   * nothing is filled in until the reporter presses Use on it;
 *   * AI-written free text is never in "Use all": it could carry text read
 *     from the photo (a phone number, a link) into a public field;
 *   * the place is never guessed from a photo.
 *
 * Feedback (all, some or none used) is sent once, when the reporter is done.
 *
 * @param {Object} props
 * @param {'photo'|'words'} props.source
 * @param {Object} props.values
 * @param {(field: string, value: unknown) => void} props.onChange
 * @param {'live'|'test'} props.mode
 */
export function AiOffer({ source, values, onChange, mode }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [decided, setDecided] = useState({}) // field -> 'used' | 'skipped'

  const photo = values.photos.find((item) => item.isPrimary) ?? values.photos[0]
  // Only a photo chosen on this device has a file to send; one already on an
  // edited report does not.
  const canAsk = source === 'photo' ? Boolean(photo?.file) : values.description.trim().length > 0
  if (source === 'photo' && !photo?.file) return null

  const suggest = async () => {
    setBusy(true)
    setError(null)
    try {
      const reply = source === 'photo'
        ? await aiService.suggestFromPhoto(photo.file)
        : await aiService.draftFromText(values.description.trim(), values.reportType)
      const suggestions = { ...(reply?.suggestions ?? {}) }
      // The words were the description: offering them back is not a suggestion.
      if (source === 'words') delete suggestions.description
      // Never offer one colour twice.
      if (suggestions.secondaryColor && suggestions.secondaryColor.value === suggestions.primaryColor?.value) delete suggestions.secondaryColor
      setDecided({})
      setResult({
        suggestions,
        typeSuggestion: source === 'words' ? suggestions.reportType ?? null : null,
        breeds: source === 'photo' ? suggestions.breedResemblance?.value ?? [] : [],
        quality: reply?.quality ?? [],
        duplicates: reply?.duplicates ?? [],
        requestId: reply?.request_id ?? null,
      })
    } catch (failure) {
      setError(t('aiAssist.failed', { message: errorText(failure) }))
    } finally {
      setBusy(false)
    }
  }

  const offered = result ? FIELDS.filter((field) => result.suggestions[field]) : []
  const isAiFreeText = (field) => FREE_TEXT.includes(field) && result.suggestions[field]?.basis === 'ai'

  const decide = (field, choice) => {
    if (choice === 'used') onChange(field, result.suggestions[field].value)
    setDecided((current) => ({ ...current, [field]: choice }))
  }
  const useAll = () => {
    for (const field of offered) {
      if (!decided[field] && !isAiFreeText(field)) decide(field, 'used')
    }
  }
  const done = () => {
    const used = offered.filter((field) => decided[field] === 'used').length
    if (result.requestId) aiService.sendFeedback(result.requestId, used === 0 ? 'none' : used === offered.length ? 'all' : 'some')
    setResult(null)
  }

  return (
    <section
      aria-labelledby={`ai-offer-${source}`}
      className="flex flex-col gap-3 rounded-card bg-brand-soft/70 p-4 sm:p-5"
      data-ai-offer={source}
    >
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-panel text-brand shadow-card">
          <Sparkles size={19} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <h3 id={`ai-offer-${source}`} className="font-semibold text-fg">
            {source === 'photo' ? t('aiAssist.photoOffer') : t('aiAssist.storyOffer')}
          </h3>
          <p className="text-sm text-fg-muted">{source === 'photo' ? t('aiAssist.photoOfferBody') : t('aiAssist.storyOfferBody')}</p>
          <p className="mt-1 text-xs text-fg-muted">{mode === 'live' ? t('aiAssist.privacyLive', { provider: aiProviderName() ?? t('aiAssist.providerUnnamed') }) : t('aiAssist.privacyTest')}</p>
        </div>
        {!result && (
          <Button type="button" variant="secondary" onClick={suggest} isLoading={busy} disabled={busy || !canAsk}>
            <Sparkles size={16} aria-hidden="true" />
            {busy ? t('aiAssist.working') : source === 'photo' ? t('aiAssist.fromPhoto') : t('aiAssist.fromWords')}
          </Button>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {result && (
        <div className="flex flex-col gap-3" data-ai-suggestions>
          {offered.length === 0 && <p className="text-sm font-semibold text-fg">{t('aiAssist.nothing')}</p>}
          {result.duplicates.length > 0 && <Notice>{t('aiAssist.duplicate')}</Notice>}
          {result.quality.map((warning) => <Notice key={warning.code}>{warning.why}</Notice>)}
          {result.typeSuggestion?.conflict && <Notice>{t(`aiAssist.typeConflict.${result.typeSuggestion.value}`)}</Notice>}

          {offered.length > 0 && (
            <ul className="flex flex-col divide-y divide-brand/15">
              {offered.map((field) => {
                const s = result.suggestions[field]
                const replaces = !isEmpty(values[field]) && values[field] !== s.value && decided[field] !== 'used'
                const state = decided[field]
                return (
                  <li key={field} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="text-xs font-bold tracking-[0.06em] text-brand-hover uppercase">
                        {t('aiAssist.suggested')} · {t(`aiAssist.field.${field}`)}
                      </p>
                      <p className={cn('font-semibold text-fg', state === 'skipped' && 'text-fg-muted line-through')}>{display(field, s.value)}</p>
                      <p className="text-xs text-fg-muted">
                        {[t(`aiAssist.basis.${s.basis}`), s.approximate ? t('aiAssist.approximate') : null,
                          replaces ? t('aiAssist.replaces', { value: display(field, values[field]) }) : null,
                          s.otherValue ? t('aiAssist.photoSaid', { value: display(field, s.otherValue) }) : null]
                          .filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    {state ? (
                      <span role="status" className="text-sm font-semibold text-fg-muted">
                        {state === 'used' ? t('aiAssist.accepted') : t('aiAssist.skipped')}
                      </span>
                    ) : (
                      <span className="flex gap-2">
                        <Button type="button" size="sm" onClick={() => decide(field, 'used')}>
                          {t('aiAssist.accept')}
                          <span className="sr-only"> {t(`aiAssist.field.${field}`)}</span>
                        </Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => decide(field, 'skipped')}>
                          {t('aiAssist.skip')}
                          <span className="sr-only"> {t(`aiAssist.field.${field}`)}</span>
                        </Button>
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {result.breeds.length > 0 && (
            <p className="text-sm text-fg">
              {t('aiAssist.resembles', { breeds: result.breeds.map((b) => (b.mixed_type ? t('aiAssist.mixedType', { name: b.name }) : b.name)).join(', ') })}
            </p>
          )}
          {result.suggestions.locationLabel && <p className="text-xs text-fg-muted">{t('aiAssist.placeNote')}</p>}
          <div className="flex flex-wrap gap-2">
            {offered.some((field) => !decided[field] && !isAiFreeText(field)) && (
              <Button type="button" size="sm" variant="secondary" onClick={useAll}>{t('aiAssist.acceptAll')}</Button>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={done}>{t('aiAssist.done')}</Button>
          </div>
        </div>
      )}
    </section>
  )
}

function Notice({ children }) {
  return (
    <p className="flex items-start gap-1.5 text-sm text-fg">
      <TriangleAlert size={16} className="mt-0.5 shrink-0 text-lost" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

function isEmpty(value) {
  return value === null || value === undefined || value === ''
}

function display(field, value) {
  if (field === 'species') return speciesLabel(value)
  if (field === 'primaryColor' || field === 'secondaryColor') return colourLabel(value)
  if (field === 'size') return PET_SIZE_LABELS[value] ?? value
  if (field === 'incidentDate') return formatDate(value)
  return String(value)
}
