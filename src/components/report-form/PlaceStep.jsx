import { useCallback, useState } from 'react'
import { Input, Select } from '@/components/ui'
import { LocationPicker } from '@/components/LazyMaps'
import { PlaceSuggestion } from './PlaceSuggestion'
import { areaHint, areaLabel, REPORT_TYPES } from '@/constants'
import { referenceService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { timeFrom12Hour, timeTo12Hour, todayAsInputValue } from '@/utils/date'
import { LIMITS } from './reportFormModel'
import { t } from '@/i18n'

const loadAreas = () => referenceService.getAreas()

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1))
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

/**
 * Step 4 — where and when (Guided Journey, 2026-11-16, after the mockup).
 *
 * The place is chosen, not typed (Correction 3): a province, then a city or
 * municipality in it, from the Philippine Standard Geographic Code via the
 * API. Three things are asked for and kept apart: the place (chosen), the spot
 * in the reporter's own words (typed), and an optional pin (clicked). None of
 * them changes another; a pin in a different city is offered as a choice
 * (PlaceSuggestion), never applied on its own.
 *
 * From 1024px the fields sit beside the map, which is the step's stage, on a
 * seafoam ground with contour lines; below that the map follows the fields.
 */
export function PlaceStep({ values, errors, onChange }) {
  const isFound = values.reportType === REPORT_TYPES.FOUND
  // Form -> map (V2 Phase 2C): the chosen city's centre, to move the map
  // there. It is where to look, not a pin: nothing is placed for the reporter.
  const loadCities = useCallback(() => referenceService.getCities(values.areaCode), [values.areaCode])
  const { data: cities } = useAsync(loadCities)
  const focus = cities?.find((city) => city.code === values.cityCode)?.center ?? null

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start">
      <div className="flex flex-col gap-5">
        <PlaceFields values={values} errors={errors} onChange={onChange} />

        <Input
          label={isFound ? t('reportForm.place.whereFound') : t('reportForm.place.whereLost')}
          required
          value={values.locationLabel}
          onChange={(event) => onChange('locationLabel', event.target.value)}
          error={errors.locationLabel}
          maxLength={LIMITS.locationLabel}
          placeholder={t('reportForm.place.wherePlaceholder')}
          hint={t('reportForm.place.whereHint')}
        />

      </div>

      {/* The map stage: seafoam ground, contour lines, the map on top. */}
      <div className="relative isolate -mx-2 flex flex-col gap-3 rounded-[1.8rem] bg-seafoam p-3 sm:mx-0 sm:p-4">
        <svg aria-hidden="true" viewBox="0 0 400 300" fill="none" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 size-full">
          {['M0 240C80 210 150 250 230 220S350 170 400 190', 'M0 70C90 40 170 90 250 60S360 20 400 30', 'M0 150C70 130 140 170 210 140S330 110 400 125'].map((d) => (
            <path key={d} d={d} className="stroke-brand/15" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <LocationPicker
          reportType={values.reportType}
          lat={values.lat}
          lng={values.lng}
          focus={focus}
          label={isFound ? t('reportForm.journey.pinChipFound') : t('reportForm.journey.pinChipLost')}
          onChange={(lat, lng) => {
            onChange('lat', lat)
            onChange('lng', lng)
          }}
        />
        <PlaceSuggestion values={values} onChange={onChange} />
      </div>

      {/* When: under both columns, so the three-part time is not squeezed. */}
      <div className="grid gap-5 border-t border-border pt-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:col-span-2 lg:grid-cols-[16rem_22rem]">
          <Input
            label={isFound ? t('reportForm.place.dateFound') : t('reportForm.place.dateLost')}
            type="date"
            required
            value={values.incidentDate}
            onChange={(event) => onChange('incidentDate', event.target.value)}
            error={errors.incidentDate}
            max={todayAsInputValue()}
          />
          <TimeOfDayField
            value={values.incidentTime}
            error={errors.incidentTime}
            onChange={(time, isIncomplete) => {
              onChange('incidentTime', time)
              onChange('incidentTimeIncomplete', isIncomplete)
            }}
          />
        </div>
    </div>
  )
}

/**
 * A province (or Metro Manila), then the cities and municipalities in it.
 *
 * The first list is of AREAS (Correction 3A): PSA's 82 provinces, plus Metro
 * Manila and BARMM's Special Geographic Area, which PSA files under no
 * province. Changing it empties the city, because a city belongs to exactly
 * one area: keeping it would let "Quezon City" sit under Cebu. Nothing else
 * moves — not the written location, and not the pin.
 */
function PlaceFields({ values, errors, onChange }) {
  const { data: areas, error: areasError } = useAsync(loadAreas)
  const loadCities = useCallback(() => referenceService.getCities(values.areaCode), [values.areaCode])
  const { data: cities, error: citiesError, isLoading: citiesLoading } = useAsync(loadCities)
  const listFailed = areasError || citiesError

  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
        <Select
          label={areaLabel()}
          required
          value={values.areaCode}
          onChange={(event) => {
            const code = event.target.value
            const area = (areas ?? []).find((item) => item.code === code)
            onChange('areaCode', code)
            // `province` is the stored column's old name: it holds the
            // area's name, "Metro Manila" included.
            onChange('province', area?.name ?? '')
            onChange('cityCode', '')
            onChange('city', '')
          }}
          error={errors.province}
          placeholder={areas ? t('common.chooseOne') : t('common.loading')}
          options={(areas ?? []).map((area) => ({ value: area.code, label: area.name }))}
          hint={areaHint()}
        />

        <Select
          label={t('labels.city')}
          required
          value={values.cityCode}
          onChange={(event) => {
            const code = event.target.value
            const city = (cities ?? []).find((item) => item.code === code)
            onChange('cityCode', code)
            onChange('city', city?.name ?? '')
          }}
          error={errors.city}
          disabled={!values.areaCode}
          placeholder={
            !values.areaCode ? t('reportForm.place.areaFirst') : citiesLoading ? t('common.loading') : t('common.chooseOne')
          }
          options={(cities ?? []).map((city) => ({ value: city.code, label: city.name }))}
        />
      </div>

      {listFailed && (
        <p role="alert" className="text-sm text-danger">
          {t('reportForm.place.listFailed')}
        </p>
      )}
    </div>
  )
}

/**
 * The approximate time, on a 12-hour clock with AM or PM chosen explicitly
 * (Correction 3). Hands the parent a 24-hour "HH:MM" — what the API and the
 * TIME column store — or "" when no time is given.
 *
 * Optional: all three empty means "I do not know". Half a time ("7" with no
 * AM or PM) is not a time, so it is reported as incomplete rather than
 * guessed at.
 */
function TimeOfDayField({ value, error, onChange }) {
  const [parts, setParts] = useState(() => timeTo12Hour(value))

  const update = (field, next) => {
    const draft = { ...parts, [field]: next }
    // Choosing an hour on its own means "on the hour" until said otherwise.
    if (field === 'hour' && next && !draft.minute) draft.minute = '00'
    setParts(draft)
    const time = timeFrom12Hour(draft)
    const isEmpty = !draft.hour && !draft.period
    onChange(time, !time && !isEmpty)
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="text-sm font-semibold text-fg">{t('reportForm.place.time')}</legend>
      <div className="grid grid-cols-3 gap-2">
        <Select
          label={t('reportForm.place.hour')}
          value={parts.hour}
          onChange={(event) => update('hour', event.target.value)}
          options={[{ value: '', label: '--' }, ...HOURS.map((h) => ({ value: h, label: h }))]}
          aria-invalid={error && !parts.hour ? true : undefined}
        />
        <Select
          label={t('reportForm.place.minutes')}
          value={parts.minute}
          onChange={(event) => update('minute', event.target.value)}
          options={[{ value: '', label: '--' }, ...MINUTES.map((m) => ({ value: m, label: m }))]}
          aria-invalid={error && !parts.minute ? true : undefined}
        />
        <Select
          label={t('reportForm.place.period')}
          value={parts.period}
          onChange={(event) => update('period', event.target.value)}
          options={[
            { value: '', label: '--' },
            { value: 'AM', label: 'AM' },
            { value: 'PM', label: 'PM' },
          ]}
          aria-invalid={error && !parts.period ? true : undefined}
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm leading-relaxed text-danger">
          {error}
        </p>
      ) : (
        <p className="text-sm leading-relaxed text-fg-muted">
          {t('reportForm.place.timeHint')}
        </p>
      )}
    </fieldset>
  )
}
