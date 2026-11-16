import { useEffect, useState } from 'react'
import { MapPinned } from 'lucide-react'
import { Button } from '@/components/ui'
import { referenceService } from '@/services'
import { t } from '@/i18n'

/**
 * Map -> form (V2 Phase 2C): after a pin is dropped, which city it falls in,
 * from the PSGC boundaries, offered and never applied by itself.
 *
 *   no city chosen yet            "This pin is in Quezon City, Metro Manila."  [Use it]
 *   the pin's city is the chosen  nothing to say
 *   a different city is chosen    "You chose Makati City, but the pin is in
 *                                 Quezon City."  [Use Quezon City] [Keep Makati City] [Move the pin]
 *
 * PSGC stays the authority: the suggestion is a city code from ph_cities, and
 * the reporter decides. A pin outside every boundary (the sea, a gap between
 * simplified shapes) suggests nothing.
 *
 * @param {Object} props
 * @param {Object} props.values  The form values (lat, lng, areaCode, cityCode, city, province).
 * @param {(field: string, value: unknown) => void} props.onChange
 */
export function PlaceSuggestion({ values, onChange }) {
  const [found, setFound] = useState(null) // { forPin, place }
  const [kept, setKept] = useState(null)   // the pin a mismatch was dismissed for
  const pin = values.lat != null && values.lng != null ? `${values.lat},${values.lng}` : null

  useEffect(() => {
    if (!pin) return undefined
    let cancelled = false
    referenceService.locate(values.lat, values.lng)
      .then((place) => { if (!cancelled) setFound({ forPin: pin, place }) })
      .catch(() => { if (!cancelled) setFound({ forPin: pin, place: null }) })
    return () => { cancelled = true }
  }, [pin, values.lat, values.lng])

  const place = found?.forPin === pin ? found.place : null
  if (!pin || !place || place.cityCode === values.cityCode) return null

  const use = () => {
    onChange('areaCode', place.areaCode)
    onChange('province', place.areaName)
    onChange('cityCode', place.cityCode)
    onChange('city', place.cityName)
  }

  if (!values.cityCode) {
    return (
      <div role="status" className="flex flex-wrap items-center gap-3 rounded-card bg-seafoam px-4 py-3 text-fg" data-place-suggestion="suggest">
        <p className="flex min-w-0 flex-1 basis-60 items-start gap-2">
          <MapPinned size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
          {t('reportForm.placeSuggest.pinIn', { city: place.cityName, area: place.areaName })}
        </p>
        <Button size="sm" onClick={use}>{t('reportForm.placeSuggest.use', { city: place.cityName })}</Button>
      </div>
    )
  }

  if (kept === pin) return null
  return (
    // A decision, not an error (Guided Journey, 2026-11-16): which place is
    // right is the reporter's call, and nothing changes until they make it.
    <div role="alert" className="flex flex-col gap-3 rounded-card bg-accent-soft/80 px-4 py-4 text-fg ring-1 ring-accent/40" data-place-suggestion="mismatch">
      <div className="flex items-start gap-2.5">
        <MapPinned size={20} className="mt-0.5 shrink-0 text-lost" aria-hidden="true" />
        <div>
          <p className="font-semibold">{t('reportForm.journey.mismatchTitle')}</p>
          <p className="text-sm">
            {t('reportForm.placeSuggest.mismatch', { chosen: values.city || t('reportForm.placeSuggest.theChosenCity'), city: place.cityName })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="accent" onClick={use}>{t('reportForm.placeSuggest.use', { city: place.cityName })}</Button>
        <Button size="sm" variant="secondary" onClick={() => setKept(pin)}>
          {t('reportForm.placeSuggest.keep', { city: values.city || t('reportForm.placeSuggest.theChosenCity') })}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => { onChange('lat', null); onChange('lng', null) }}>
          {t('reportForm.placeSuggest.movePin')}
        </Button>
      </div>
    </div>
  )
}
