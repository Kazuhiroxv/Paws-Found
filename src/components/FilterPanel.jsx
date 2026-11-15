import { useState } from 'react'
import { CalendarDays, Check, ChevronDown, CircleCheck, Layers, MapPin, Palette, PawPrint, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Input, Select } from '@/components/ui'
import { cn } from '@/utils/cn'
import {
  areaLabel,
  PET_SIZE_LABELS,
  REPORT_STATUS_LABELS,
  REPORT_STATUS_ORDER,
  REPORT_TYPE_LABELS,
} from '@/constants'
import { optionsFromLabels, orderedOptionsFromLabels } from '@/utils/options'
import { DATE_PRESET_DAYS, datePresetOf, daysAgoAsInputValue, todayAsInputValue } from '@/utils/date'
import { t } from '@/i18n'

const ANY = ''

/**
 * The filter controls for Explore (restyled in UI-1B to the Explore mockup).
 *
 * Presentational as far as the FILTERS are concerned: it holds none of them,
 * so the page can render this panel in the desktop rail and inside the mobile
 * sheet and both stay in step. The only state here is UI state (which groups
 * are open, whether the custom date range is showing).
 *
 * Two kinds of filter, kept visibly apart. The search context (report type,
 * species, when, where, status) narrows reliably. Appearance (size, colour)
 * depends on how each reporter described the pet, so it sits under "Refine
 * appearance" with a note to use it loosely: a finder's "tan" is an owner's
 * "brown". The filters themselves behave exactly as before.
 */
export function FilterPanel({
  filters,
  onChange,
  onClear,
  hasActiveFilters,
  speciesOptions = [],
  colourOptions = [],
  areaOptions = [],
  cityOptions = [],
  showTitle = true,
  framed = true,
}) {
  const setCount = (...fields) => fields.filter((field) => filters[field]).length

  return (
    // One designed surface in the desktop rail (character restored,
    // 2026-11-15); the groups inside it stay flat, separated by rules, never a
    // card per group. A small teal icon marks each major group, not each
    // option. The phone sheet is already a surface, so there it is bare and
    // its own header carries the title.
    <div className={cn('flex flex-col', framed && 'rounded-card bg-panel px-5 pt-4 pb-5 ring-1 ring-border')}>
      <div className={cn('flex items-center justify-between gap-3 pb-2', !showTitle && 'sr-only')}>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-fg">
          <SlidersHorizontal size={18} className="text-brand-hover" aria-hidden="true" />
          {t('filters.title')}
        </h2>
        {hasActiveFilters && (
          <button type="button" onClick={onClear} className="inline-flex min-h-9 items-center text-sm font-semibold text-brand-hover hover:underline">
            {t('filters.clearAll')}
          </button>
        )}
      </div>

      {/* Report type: three options and the most consequential filter on the
          page, so a visible choice rather than a dropdown. The chosen one is
          marked with a check as well as its colour. */}
      <FilterGroup icon={Layers} title={t('filters.reportType')} defaultOpen>
        <div className="flex rounded-control bg-surface-muted p-1" role="group" aria-label={t('filters.reportType')}>
          {[{ value: ANY, label: t('filters.both') }, ...optionsFromLabels(REPORT_TYPE_LABELS)].map((option) => {
            const chosen = filters.reportType === option.value
            const tone =
              option.value === 'lost' ? 'bg-lost-soft text-lost' : option.value === 'found' ? 'bg-found-soft text-found' : 'bg-brand-soft text-brand-hover'

            return (
              <button
                key={option.value || 'any'}
                type="button"
                onClick={() => onChange('reportType', option.value)}
                aria-pressed={chosen}
                className={cn(
                  'flex flex-1 items-center justify-center gap-1 rounded-control px-2 py-2 text-sm transition-colors pointer-coarse:min-h-11',
                  chosen ? cn(tone, 'font-semibold') : 'text-fg-muted hover:text-fg',
                )}
              >
                {chosen && <Check size={14} aria-hidden="true" />}
                {option.label}
              </button>
            )
          })}
        </div>
      </FilterGroup>

      <FilterGroup icon={PawPrint} title={t('filters.species')} activeCount={setCount('species')} defaultOpen>
        <Select
          label={<span className="sr-only">{t('filters.species')}</span>}
          value={filters.species}
          onChange={(event) => onChange('species', event.target.value)}
          options={[{ value: ANY, label: t('filters.anySpecies') }, ...speciesOptions]}
        />
      </FilterGroup>

      {/* Date starts open, near the top: "lost dogs, but only recent ones" is
          the second thing anyone asks. Presets set the existing start date;
          a custom range shows the two date fields. */}
      <FilterGroup icon={CalendarDays} title={t('filters.date')} activeCount={setCount('dateFrom', 'dateTo')} defaultOpen>
        <DateChoice filters={filters} onChange={onChange} />
      </FilterGroup>

      <FilterGroup icon={MapPin} title={t('filters.place')} activeCount={setCount('areaCode', 'cityCode', 'city')} defaultOpen>
        <Select
          label={areaLabel()}
          value={filters.areaCode}
          onChange={(event) => onChange('areaCode', event.target.value)}
          options={[{ value: ANY, label: t('filters.anywhere') }, ...areaOptions]}
        />
        <Select
          label={t('labels.city')}
          value={filters.cityCode}
          onChange={(event) => onChange('cityCode', event.target.value)}
          disabled={!filters.areaCode}
          options={[{ value: ANY, label: filters.areaCode ? t('filters.anyCity') : t('filters.areaFirst') }, ...cityOptions]}
        />
      </FilterGroup>

      <FilterGroup icon={CircleCheck} title={t('filters.status')} activeCount={setCount('status')} defaultOpen>
        <Select
          label={<span className="sr-only">{t('filters.reportStatus')}</span>}
          value={filters.status}
          onChange={(event) => onChange('status', event.target.value)}
          options={[{ value: ANY, label: t('filters.anyStatus') }, ...orderedOptionsFromLabels(REPORT_STATUS_LABELS, REPORT_STATUS_ORDER)]}
        />
      </FilterGroup>

      {/* Appearance: set apart by a heavier rule, with the reason. */}
      <div className="mt-3 border-t-2 border-border-strong pt-1">
        <FilterGroup icon={Palette} title={t('filters.refine')} activeCount={setCount('size', 'color')} defaultOpen bare>
          <p className="-mt-2 text-sm text-fg-muted">{t('filters.refineHint')}</p>
          <Select
            label={t('filters.size')}
            value={filters.size}
            onChange={(event) => onChange('size', event.target.value)}
            options={[{ value: ANY, label: t('filters.anySize') }, ...optionsFromLabels(PET_SIZE_LABELS)]}
          />
          <Select
            label={t('filters.colour')}
            value={filters.color}
            onChange={(event) => onChange('color', event.target.value)}
            options={[{ value: ANY, label: t('filters.anyColour') }, ...colourOptions]}
            hint={t('filters.colourHint')}
          />
        </FilterGroup>
      </div>

      <button
        type="button"
        onClick={onClear}
        disabled={!hasActiveFilters}
        className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-control border border-border-strong text-sm font-semibold text-fg transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
      >
        <RotateCcw size={15} aria-hidden="true" />
        {t('filters.clearAllFilters')}
      </button>
    </div>
  )
}

/**
 * When: any time, the last 7 / 30 / 90 days, or a custom range. Radio buttons,
 * so the choice is one keyboard stop and read out as a group. A preset sets
 * the existing start date (and clears the end), so the search the API runs is
 * the same one it always ran.
 */
function DateChoice({ filters, onChange }) {
  const preset = datePresetOf(filters.dateFrom, filters.dateTo)
  const [customOpen, setCustomOpen] = useState(false)
  const current = customOpen && preset === 'any' ? 'custom' : preset

  const choose = (value) => {
    if (value === 'custom') {
      setCustomOpen(true)
      return
    }
    setCustomOpen(false)
    onChange('dateTo', ANY)
    onChange('dateFrom', value === 'any' ? ANY : daysAgoAsInputValue(value))
  }

  const options = [
    { value: 'any', label: t('filters.anyTime') },
    ...DATE_PRESET_DAYS.map((days) => ({ value: days, label: t(`filters.last${days}`) })),
    { value: 'custom', label: t('filters.customRange') },
  ]

  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="sr-only">{t('filters.date')}</legend>
      {options.map((option) => (
        <label key={option.value} className="flex min-h-9 cursor-pointer items-center gap-2.5 text-[0.9375rem] text-fg pointer-coarse:min-h-11">
          <input
            type="radio"
            name="explore-date"
            checked={current === option.value}
            onChange={() => choose(option.value)}
            className="size-4 accent-[var(--color-brand-hover)]"
          />
          <span className={cn(current === option.value && 'font-semibold')}>{option.label}</span>
        </label>
      ))}

      {current === 'custom' && (
        <div className="mt-2 flex flex-col gap-3">
          <Input
            label={t('filters.from')}
            type="date"
            value={filters.dateFrom}
            max={filters.dateTo || todayAsInputValue()}
            onChange={(event) => onChange('dateFrom', event.target.value)}
          />
          <Input
            label={t('filters.to')}
            type="date"
            value={filters.dateTo}
            min={filters.dateFrom || undefined}
            max={todayAsInputValue()}
            onChange={(event) => onChange('dateTo', event.target.value)}
          />
        </div>
      )}
    </fieldset>
  )
}

/**
 * One collapsible group of filters. A button with `aria-expanded` rather
 * than `<details>`, 44px tall as a touch target. The badge is a number and a
 * word, never a bare dot.
 */
function FilterGroup({ icon: Icon, title, activeCount = 0, defaultOpen = false, bare = false, children }) {
  const [isOpen, setIsOpen] = useState(defaultOpen || activeCount > 0)

  return (
    <div className={cn(!bare && 'border-t border-border pt-1')}>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        className="flex min-h-11 w-full items-center justify-between gap-2 text-left"
      >
        <span className="flex items-center gap-2 font-semibold text-fg">
          <Icon size={14} strokeWidth={1.75} className="shrink-0 text-brand/75" aria-hidden="true" />
          {title}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {activeCount > 0 && (
            <span className="rounded-pill bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-hover">
              {t('filters.set', { count: activeCount })}
            </span>
          )}
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={cn('text-fg-muted transition-transform duration-150', isOpen && 'rotate-180')}
          />
        </span>
      </button>

      {isOpen && <div className="flex flex-col gap-3 pt-1 pb-3">{children}</div>}
    </div>
  )
}
