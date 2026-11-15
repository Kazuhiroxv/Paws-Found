import { useRef, useState } from 'react'
import { Camera, ChevronDown, ImagePlus, Sparkles, TriangleAlert } from 'lucide-react'
import { Button, Checkbox, Textarea } from '@/components/ui'
import { PET_SIZE_LABELS, colourLabel, speciesLabel } from '@/constants'
import { aiService } from '@/services'
import { createId } from '@/utils/id'
import { formatDate } from '@/utils/date'
import { errorText } from '@/i18n/apiErrors'
import { t } from '@/i18n'
import { VoiceInput } from './VoiceInput'

const FREE_TEXT = ['distinctiveMarkings', 'locationLabel', 'description']

/** The form fields a suggestion may fill, in the order they are listed. */
const FIELDS = ['species', 'primaryColor', 'secondaryColor', 'size', 'distinctiveMarkings',
  'incidentDate', 'incidentTime', 'locationLabel', 'description']

/**
 * "Start from a photo or your own words" (V2 Phase 3B, 3D, 3E).
 *
 * The reporter adds a photo, a sentence, or speaks; the server suggests
 * fields; the reporter sees each suggestion with where it came from and
 * ticks the ones to use. Nothing is filled in until they press Use. A field
 * they already filled is never replaced unless they tick it. The place is
 * never guessed from a photo: the words they said are offered as the
 * landmark, and they still choose the province and city.
 *
 * Optional throughout: the form below works the same without it.
 *
 * @param {Object} props
 * @param {Object} props.values
 * @param {(field: string, value: unknown) => void} props.onChange
 * @param {'live'|'test'} props.mode
 */
export function AiAssistPanel({ values, onChange, mode }) {
  const [photo, setPhoto] = useState(null)        // { file, url }
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)      // merged suggestions and notes
  const [chosen, setChosen] = useState({})
  const [addPhoto, setAddPhoto] = useState(true)
  // Closed until asked for (UX pass): one row instead of a panel that pushed
  // the first field two screens down on a phone.
  const [open, setOpen] = useState(false)
  const inputRef = useRef(null)

  const choosePhoto = (event) => {
    const file = event.target.files?.[0]
    if (file) setPhoto({ file, url: URL.createObjectURL(file) })
    if (inputRef.current) inputRef.current.value = ''
  }

  const suggest = async () => {
    setBusy(true)
    setError(null)
    try {
      const [fromPhoto, fromWords] = await Promise.all([
        photo ? aiService.suggestFromPhoto(photo.file) : null,
        text.trim() ? aiService.draftFromText(text.trim(), values.reportType) : null,
      ])
      const merged = mergeSuggestions(fromPhoto?.suggestions ?? {}, fromWords?.suggestions ?? {})
      const ticks = {}
      for (const field of FIELDS) {
        // Free text written by AI starts unticked: it could carry text read
        // from the photo (a phone number, a link) into a public field (review L-4).
        const aiFreeText = FREE_TEXT.includes(field) && merged[field]?.basis === 'ai'
        if (merged[field]) ticks[field] = !aiFreeText && (isEmpty(values[field]) || values[field] === merged[field].value)
      }
      setChosen(ticks)
      setResult({
        suggestions: merged,
        typeSuggestion: fromWords?.suggestions?.reportType ?? null,
        breeds: fromPhoto?.suggestions?.breedResemblance?.value ?? [],
        quality: fromPhoto?.quality ?? [],
        duplicates: fromPhoto?.duplicates ?? [],
        sources: [fromPhoto?.source, fromWords?.source].filter(Boolean),
        requestIds: [fromPhoto?.request_id, fromWords?.request_id].filter(Boolean),
      })
    } catch (failure) {
      setError(t('aiAssist.failed', { message: errorText(failure) }))
    } finally {
      setBusy(false)
    }
  }

  const finish = (accepted) => {
    for (const id of result.requestIds) aiService.sendFeedback(id, accepted)
    setResult(null)
  }

  const use = () => {
    const fields = FIELDS.filter((field) => result.suggestions[field] && chosen[field])
    for (const field of fields) onChange(field, result.suggestions[field].value)
    if (photo && addPhoto) {
      onChange('photos', [...values.photos, {
        id: createId('photo'), file: photo.file, url: photo.url, alt: '', isPrimary: values.photos.length === 0,
      }])
    }
    const offered = FIELDS.filter((field) => result.suggestions[field]).length
    finish(fields.length === 0 ? 'none' : fields.length === offered ? 'all' : 'some')
  }

  const offered = result ? FIELDS.filter((field) => result.suggestions[field]) : []

  return (
    <section aria-labelledby="ai-assist-title" className="flex flex-col gap-4 rounded-card border border-brand/30 bg-brand-soft/40 p-3 sm:p-4">
      <h2 id="ai-assist-title" className="text-base font-semibold text-fg">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="ai-assist-body"
          onClick={() => setOpen((value) => !value)}
          className="flex min-h-11 w-full items-center gap-3 rounded-control text-left"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-panel text-brand shadow-card">
            <Sparkles size={18} aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span>{t('aiAssist.title')}</span>
            {!open && <span className="hidden text-sm font-normal text-fg-muted sm:block">{t('aiAssist.collapsedHint')}</span>}
          </span>
          <ChevronDown size={18} aria-hidden="true" className={`ml-auto shrink-0 text-fg-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>

      {open && (
      <div id="ai-assist-body" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-fg-muted">{t('aiAssist.intro')}</p>
        <p className="text-xs text-fg-muted">{t(mode === 'live' ? 'aiAssist.privacyLive' : 'aiAssist.privacyTest')}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex flex-col items-start gap-2">
          {photo ? (
            <img src={photo.url} alt={t('aiAssist.photoAlt')} className="h-28 w-28 rounded-control object-cover" />
          ) : (
            <div className="flex h-28 w-28 items-center justify-center rounded-control border border-dashed border-border-strong text-fg-muted">
              <ImagePlus size={28} aria-hidden="true" />
            </div>
          )}
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
            id="ai-assist-photo" onChange={choosePhoto} />
          {/* V2 Phase 4B: the camera, on touch screens only (see PhotosStep). */}
          <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={t('aiAssist.takePhoto')}
            id="ai-assist-camera" onChange={choosePhoto} />
          <label htmlFor="ai-assist-camera"
            className="hidden min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold text-brand underline pointer-coarse:inline-flex">
            <Camera size={16} aria-hidden="true" />
            {t('aiAssist.takePhoto')}
          </label>
          <label htmlFor="ai-assist-photo" className="inline-flex cursor-pointer items-center text-sm font-semibold text-brand underline pointer-coarse:min-h-11">
            {photo ? t('aiAssist.changePhoto') : t('aiAssist.choosePhoto')}
          </label>
        </div>
        <div className="flex flex-col gap-2">
          <Textarea
            label={t('aiAssist.wordsLabel')}
            hint={t('aiAssist.wordsHint')}
            value={text}
            maxLength={1000}
            rows={3}
            onChange={(event) => setText(event.target.value)}
          />
          <VoiceInput onText={(heard) => setText((current) => (current ? `${current} ${heard}` : heard))} />
        </div>
      </div>

      <div>
        <Button type="button" onClick={suggest} disabled={busy || (!photo && !text.trim())}>
          <Sparkles size={16} aria-hidden="true" />
          {busy ? t('aiAssist.working') : t('aiAssist.suggest')}
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {result && (
        <div className="flex flex-col gap-3 rounded-control border border-border bg-panel p-4" data-ai-suggestions>
          <p className="text-sm font-semibold text-fg">
            {offered.length > 0 ? t('aiAssist.review') : t('aiAssist.nothing')}
          </p>
          {result.duplicates.length > 0 && (
            <Notice>{t('aiAssist.duplicate')}</Notice>
          )}
          {result.quality.map((warning) => <Notice key={warning.code}>{warning.why}</Notice>)}
          {result.typeSuggestion?.conflict && <Notice>{t(`aiAssist.typeConflict.${result.typeSuggestion.value}`)}</Notice>}

          {offered.length > 0 && (
            <ul className="flex flex-col gap-2">
              {offered.map((field) => {
                const s = result.suggestions[field]
                const replaces = !isEmpty(values[field]) && values[field] !== s.value
                return (
                  <li key={field} className="flex flex-col gap-0.5">
                    <Checkbox
                      label={`${t(`aiAssist.field.${field}`)}: ${display(field, s.value)}`}
                      hint={[t(`aiAssist.basis.${s.basis}`), s.approximate ? t('aiAssist.approximate') : null,
                        replaces ? t('aiAssist.replaces', { value: display(field, values[field]) }) : null,
                        s.otherValue ? t('aiAssist.photoSaid', { value: display(field, s.otherValue) }) : null]
                        .filter(Boolean).join(' · ')}
                      checked={Boolean(chosen[field])}
                      onChange={(event) => setChosen({ ...chosen, [field]: event.target.checked })}
                    />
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
          {photo && (
            <Checkbox label={t('aiAssist.addPhoto')} checked={addPhoto} onChange={(event) => setAddPhoto(event.target.checked)} />
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={use}>{t('aiAssist.useChosen')}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => finish('none')}>{t('aiAssist.ignore')}</Button>
          </div>
        </div>
      )}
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

/**
 * The person's own words win over the photo for anything they said; the
 * photo fills the rest. When the two disagree the other reading is shown.
 */
function mergeSuggestions(fromPhoto, fromWords) {
  const merged = {}
  for (const field of FIELDS) {
    const words = fromWords[field]
    const pic = fromPhoto[field]
    if (words && pic && words.value !== pic.value) merged[field] = { ...words, otherValue: pic.value }
    else if (words) merged[field] = words
    else if (pic) merged[field] = pic
  }
  // The photo's second colour can be the words' first: never offer one colour twice.
  if (merged.secondaryColor && merged.secondaryColor.value === merged.primaryColor?.value) delete merged.secondaryColor
  return merged
}

function display(field, value) {
  if (field === 'species') return speciesLabel(value)
  if (field === 'primaryColor' || field === 'secondaryColor') return colourLabel(value)
  if (field === 'size') return PET_SIZE_LABELS[value] ?? value
  if (field === 'incidentDate') return formatDate(value)
  return String(value)
}
