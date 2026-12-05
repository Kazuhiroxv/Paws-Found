import { useEffect, useState } from 'react'
import { Check, ScanSearch } from 'lucide-react'
import { speciesLabel } from '@/constants'
import { detectPets, petBoxOf } from '@/utils/petDetector'
import { t } from '@/i18n'

/**
 * Under the main photo: what the in-browser detector saw in it (V2, 29 Nov
 * 2026; src/utils/petDetector.js). The photo is checked on the device and
 * never sent anywhere for this.
 *
 * It suggests and the person decides: "Use Dog as the kind of animal" is a
 * button, never a silent change. Nothing seen is said plainly and gently, as
 * advice about the photo, not a refusal. If the detector cannot load, nothing
 * is shown and the step works as before.
 *
 * Only photos chosen in this browser (they have a file); a saved photo being
 * edited is not checked again. Skipped when the browser asks to save data
 * (Data Saver), since the detector is about 7.5 MB the first time.
 *
 * @param {Object} props
 * @param {{id: string, file?: File, url?: string}} props.photo  The main photo.
 * @param {string} props.species  The kind of animal chosen so far, if any.
 * @param {(species: string) => void} props.onUseSpecies
 */
export function PetCheck({ photo, photos = [], species, onUseSpecies }) {
  // Results by photo id, so going back to a photo does not check it again.
  const [results, setResults] = useState({})
  // A device asking to save data is not sent the 7.5 MB detector (D13).
  const saveData = typeof navigator !== 'undefined' && navigator.connection?.saveData === true
  const file = saveData ? null : photo?.file
  const id = photo?.id

  useEffect(() => {
    if (!file || results[id]) return undefined
    let live = true
    detectPets(file)
      .then((found) => { if (live) setResults((current) => ({ ...current, [id]: { status: 'done', ...found } })) })
      .catch(() => { if (live) setResults((current) => ({ ...current, [id]: { status: 'unavailable' } })) })
    return () => { live = false }
  }, [file, id, results])

  // The other photos are checked quietly, one after another, only so the upload
  // can say where the pet is in each (petBoxOf; the photo comparison crops to it).
  const otherFiles = saveData ? [] : photos.filter((other) => other.file && other.id !== id).map((other) => other.file)
  useEffect(() => {
    let live = true
    ;(async () => {
      for (const other of otherFiles) {
        if (!live) return
        if (!petBoxOf(other)) await detectPets(other).catch(() => null)
      }
    })()
    return () => { live = false }
  }, [otherFiles.length]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!file) return null
  const result = results[id]
  if (result?.status === 'unavailable') return null

  if (!result) {
    return (
      <p aria-live="polite" className="flex items-center gap-2 text-sm text-fg-muted">
        <ScanSearch size={16} aria-hidden="true" className="motion-safe:animate-pulse" />
        {t('reportForm.petCheck.checking')}
      </p>
    )
  }

  const best = result.pets[0]
  if (!best) {
    return (
      <div aria-live="polite" className="flex items-start gap-3 rounded-control bg-warm-band p-3.5 text-sm text-fg ring-1 ring-accent/30">
        <ScanSearch size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-lost" />
        <div>
          <p className="font-bold">{t('reportForm.petCheck.noneTitle')}</p>
          <p className="mt-0.5">{t('reportForm.petCheck.noneBody')}</p>
        </div>
      </div>
    )
  }

  const name = speciesLabel(best.species).toLowerCase()
  const box = best.box
  return (
    <div aria-live="polite" className="flex items-start gap-3.5 rounded-control bg-seafoam p-3.5 text-sm text-fg ring-1 ring-brand/20">
      {/* The photo small, with the box the detector drew. For the eye only: the sentence says it. */}
      <div aria-hidden="true" className="relative w-24 shrink-0 overflow-hidden rounded-[0.6rem] bg-surface-muted sm:w-28" style={{ aspectRatio: `${result.width} / ${result.height}` }}>
        <img src={photo.url} alt="" className="size-full object-fill" />
        <span
          className="absolute rounded-sm border-2 border-accent shadow-[0_0_0_1px_rgb(0_0_0/0.35)]"
          style={{
            left: `${(box.x / result.width) * 100}%`,
            top: `${(box.y / result.height) * 100}%`,
            width: `${(box.width / result.width) * 100}%`,
            height: `${(box.height / result.height) * 100}%`,
          }}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-bold text-brand-deep">
          {t(best.score >= 0.7 ? 'reportForm.petCheck.likely' : 'reportForm.petCheck.possibly', { species: name })}
        </p>
        <p className="text-fg-muted">{t('reportForm.petCheck.onDevice')}</p>
        {species === best.species ? (
          <p className="inline-flex items-center gap-1 font-semibold text-brand-hover">
            <Check size={14} aria-hidden="true" />
            {t('reportForm.petCheck.matches')}
          </p>
        ) : (
          <button
            type="button"
            onClick={() => onUseSpecies(best.species)}
            className="mt-1 inline-flex min-h-9 w-fit items-center rounded-pill bg-brand-deep px-3.5 font-bold text-fg-inverted transition-colors hover:bg-brand-hover"
          >
            {t('reportForm.petCheck.use', { species: speciesLabel(best.species) })}
          </button>
        )}
      </div>
    </div>
  )
}
