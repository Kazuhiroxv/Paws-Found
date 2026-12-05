import { useRef, useState } from 'react'
import { Camera, ImagePlus, Star, Trash2 } from 'lucide-react'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { Button, Input } from '@/components/ui'
import { createId } from '@/utils/id'
import { cn } from '@/utils/cn'
import { LIMITS, PHOTO_RULES } from './reportFormModel'
import { PetCheck } from './PetCheck'
import { t } from '@/i18n'

/**
 * Step 1 — photographs (Guided Journey, 2026-11-16: first, because a photo is
 * what people recognise and what the assistant can read).
 *
 * A photo stage rather than an upload box: empty, a warm drop area whose main
 * action is the camera on a phone; filled, the main photo large with the
 * others as a strip, each with Make main and Remove. Descriptions (alt text)
 * are optional and sit behind a disclosure, so they do not crowd the photos.
 *
 * The rules are unchanged: optional, up to five, JPEG/PNG/WebP, 5 MB each,
 * checked as files are chosen and again by the server. Files are previewed
 * with object URLs, revoked when a photo is removed.
 */
export function PhotosStep({ values, onChange, isEditing = false, aiOffer = null, petCheck = false }) {
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const [fileErrors, setFileErrors] = useState([])
  const inputRef = useRef(null)
  const main = values.photos.find((photo) => photo.isPrimary) ?? values.photos[0]
  const full = values.photos.length >= PHOTO_RULES.maxCount

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList)
    const problems = []
    const accepted = []

    for (const file of incoming) {
      if (values.photos.length + accepted.length >= PHOTO_RULES.maxCount) {
        // Keys, not sentences, so a message showing when the language
        // changes is shown again in the new one.
        problems.push(['reportForm.photos.tooMany', { max: PHOTO_RULES.maxCount }])
        break
      }
      if (!PHOTO_RULES.acceptedTypes.includes(file.type)) {
        problems.push(['reportForm.photos.wrongType', { name: file.name }])
        continue
      }
      if (file.size > PHOTO_RULES.maxBytes) {
        problems.push(['reportForm.photos.tooLarge', { name: file.name }])
        continue
      }
      accepted.push({
        id: createId('photo'),
        // The file itself is kept: it is what gets uploaded once the report
        // has an id, and what the assistant reads.
        file,
        url: URL.createObjectURL(file),
        alt: '',
        isPrimary: values.photos.length + accepted.length === 0,
      })
    }

    setFileErrors(problems)
    if (accepted.length > 0) onChange('photos', [...values.photos, ...accepted])
    if (inputRef.current) inputRef.current.value = ''
  }

  const removePhoto = (id) => {
    const photo = values.photos.find((item) => item.id === id)
    if (photo?.url?.startsWith('blob:')) URL.revokeObjectURL(photo.url)
    const remaining = values.photos.filter((item) => item.id !== id)
    if (remaining.length > 0 && !remaining.some((item) => item.isPrimary)) {
      remaining[0] = { ...remaining[0], isPrimary: true }
    }
    onChange('photos', remaining)
  }

  // As on the pet step: a breed belongs to one species, so a new species clears it.
  const chooseSpecies = (species) => {
    if (species !== values.species) onChange('breed', '')
    onChange('species', species)
  }

  const setPrimary = (id) => onChange('photos', values.photos.map((photo) => ({ ...photo, isPrimary: photo.id === id })))
  const updateAlt = (id, alt) => onChange('photos', values.photos.map((photo) => (photo.id === id ? { ...photo, alt } : photo)))

  const pickers = (
    <>
      <input
        ref={inputRef}
        id="report-photos"
        type="file"
        multiple
        accept={PHOTO_RULES.accept}
        onChange={(event) => addFiles(event.target.files)}
        className="sr-only"
        disabled={full}
      />
      {/* V2 Phase 4B: the camera straight away, where the pointer is a finger. */}
      <input
        id="report-photos-camera"
        type="file"
        accept="image/*"
        capture="environment"
        aria-label={t('reportForm.photos.takePhoto')}
        onChange={(event) => { addFiles(event.target.files); event.target.value = '' }}
        className="sr-only"
        disabled={full}
      />
    </>
  )

  const actions = (
    <div className="flex flex-wrap justify-center gap-2">
      <Button as="label" htmlFor="report-photos-camera" size="lg" className={cn('hidden cursor-pointer pointer-coarse:inline-flex', full && 'pointer-events-none opacity-50')}>
        <Camera size={20} aria-hidden="true" />
        {t('reportForm.photos.takePhoto')}
      </Button>
      <Button as="label" htmlFor="report-photos" variant="secondary" size="lg" className={cn('cursor-pointer', full && 'pointer-events-none opacity-50')}>
        <ImagePlus size={20} aria-hidden="true" />
        {t('reportForm.photos.choose')}
      </Button>
    </div>
  )

  return (
    <div
      className="flex flex-col gap-5"
      onDragOver={(event) => { event.preventDefault(); setIsDraggingOver(true) }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setIsDraggingOver(false) }}
      onDrop={(event) => { event.preventDefault(); setIsDraggingOver(false); addFiles(event.dataTransfer.files) }}
    >
      {pickers}

      {main ? (
        <div className="flex flex-col gap-4">
          {/* The main photo, large: the report's picture. */}
          <figure className="relative overflow-hidden rounded-[1.6rem] bg-panel p-2 shadow-raised ring-1 ring-black/5">
            <div className="relative aspect-[16/10] overflow-hidden rounded-[1.2rem] bg-surface-muted">
              {main.url && <img src={main.url} alt="" aria-hidden="true" className="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-2xl" />}
              <img
                src={main.url ?? photoPlaceholder}
                alt={main.alt || t('reportForm.photos.undescribed', { number: values.photos.indexOf(main) + 1 })}
                className="relative size-full object-contain"
              />
              <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-pill bg-panel/90 px-2.5 py-1 text-xs font-semibold text-brand-hover shadow-card">
                <Star size={12} aria-hidden="true" />
                {t('reportForm.photos.main')}
              </span>
            </div>
          </figure>

          {/* Every photo, the main one marked; the rest can be made main. */}
          <ul className="flex flex-wrap gap-3" aria-label={t('reportForm.steps.photos')}>
            {values.photos.map((photo, index) => (
              <li key={photo.id} className="flex w-32 flex-col gap-1.5">
                <img
                  src={photo.url ?? photoPlaceholder}
                  alt=""
                  className={cn('aspect-4/3 w-full rounded-control object-cover', photo.isPrimary ? 'ring-3 ring-brand' : 'ring-1 ring-border')}
                />
                <div className="flex flex-wrap gap-x-2">
                  {/* Marked in words as well as by the ring. */}
                  {photo.isPrimary && <span className="min-h-9 py-2 text-sm font-semibold text-brand-hover">{t('reportForm.photos.main')}</span>}
                  {!photo.isPrimary && (
                    <button type="button" onClick={() => setPrimary(photo.id)} className="min-h-9 text-sm font-semibold text-brand-hover hover:underline">
                      {t('reportForm.photos.makeMain')}
                    </button>
                  )}
                  <button type="button" onClick={() => removePhoto(photo.id)} className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-danger hover:underline">
                    <Trash2 size={13} aria-hidden="true" />
                    {t('common.remove')}
                    <span className="sr-only"> {t('reportForm.photos.photoNumber', { number: index + 1 })}</span>
                  </button>
                </div>
              </li>
            ))}
            {!full && (
              <li className="flex w-32">
                <label
                  htmlFor="report-photos"
                  className="flex aspect-4/3 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-control border-2 border-dashed border-brand/30 text-sm font-semibold text-brand-hover hover:bg-brand-soft"
                >
                  <ImagePlus size={20} aria-hidden="true" />
                  {t('reportForm.photos.choose')}
                </label>
              </li>
            )}
          </ul>

          {/* Optional, never required (Kyle, 5 Dec 2026): matching compares every photo
              of both reports and keeps the closest pair, so another side gives it more to go on. */}
          {values.photos.length < 3 && !full && (
            <p className="text-sm text-fg-muted">{t('reportForm.photos.moreAngles')}</p>
          )}

          {petCheck && <PetCheck photo={main} photos={values.photos} species={values.species} onUseSpecies={chooseSpecies} />}

          {aiOffer}

          <details className="group">
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-brand-hover">{t('reportForm.journey.describeToggle')}</summary>
            <div className="flex flex-col gap-4 pt-2">
              {values.photos.map((photo, index) => (
                <Input
                  key={photo.id}
                  label={t('reportForm.photos.describe', { number: index + 1 })}
                  value={photo.alt}
                  onChange={(event) => updateAlt(photo.id, event.target.value)}
                  maxLength={LIMITS.photoAlt}
                  placeholder={t('reportForm.photos.describePlaceholder')}
                  hint={index === 0 ? t('reportForm.photos.describeHint') : undefined}
                />
              ))}
            </div>
          </details>
        </div>
      ) : (
        // The empty stage: warm, large, and a drop target as well as buttons.
        <div
          className={cn(
            'relative isolate flex flex-col items-center gap-4 overflow-hidden rounded-[1.6rem] px-6 py-12 text-center transition-colors sm:py-16',
            isDraggingOver ? 'bg-brand-soft ring-2 ring-brand' : 'bg-warm-band ring-1 ring-accent/25',
          )}
        >
          <span aria-hidden="true" className="pointer-events-none absolute -top-16 -right-16 -z-10 size-64 rounded-full border-2 border-dashed border-accent/25" />
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-10 -z-10 size-56 rounded-full bg-accent-soft" />
          <span className="flex size-16 items-center justify-center rounded-full bg-panel text-brand shadow-raised">
            <Camera size={28} aria-hidden="true" />
          </span>
          <p className="max-w-md text-lg font-semibold text-fg">{t('reportForm.photos.intro')}</p>
          {actions}
          <p className="hidden text-sm text-fg-muted sm:block">
            {isDraggingOver ? t('reportForm.photos.dropHere') : t('reportForm.photos.dragHere')}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-1 text-sm text-fg-muted">
        <p className="font-semibold text-fg" aria-live="polite" data-photo-count>
          {t(full ? 'reportForm.photos.countFull' : 'reportForm.photos.count', { count: values.photos.length, max: PHOTO_RULES.maxCount })}
        </p>
        <p>{t('reportForm.photos.rule1')}</p>
        <p>{t('reportForm.photos.rule2', { max: PHOTO_RULES.maxCount })}</p>
        {!isEditing && <p>{t('reportForm.journey.photosNotInDraft')}</p>}
      </div>

      {fileErrors.length > 0 && (
        <ul role="alert" className="flex flex-col gap-1 text-sm text-danger">
          {fileErrors.map(([key, vars]) => (
            <li key={key + JSON.stringify(vars)}>{t(key, vars)}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
