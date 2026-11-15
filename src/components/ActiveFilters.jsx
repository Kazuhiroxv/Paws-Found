import { X } from 'lucide-react'
import { PET_SIZE_LABELS, REPORT_STATUS_LABELS, REPORT_TYPE_LABELS, colourLabel, speciesLabel } from '@/constants'
import { describeFilter } from '@/utils/filterDescriptions'
import { formatDate } from '@/utils/date'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'

/**
 * Chips for every filter currently applied, each removable on its own.
 *
 * Without these, a filter set on mobile (where the panel is behind a sheet) is
 * invisible, and an empty result looks like a bug rather than a narrow search.
 *
 * UI-1B: the Explore mockup's pills. Each says the value alone ("Lost",
 * "Metro Manila"), with an icon for its kind; its accessible name is the full
 * description ("Remove this filter: Type: Lost"), the same words the printout
 * uses, so nothing is lost to a screen reader.
 *
 * @param {Object} props
 * @param {Object} props.filters
 * @param {Record<string, string|undefined>} [props.names]  Words for filters
 *   held as codes (area and city) or as dates (a date preset).
 * @param {(field: string) => void} props.onRemove
 * @param {() => void} [props.onClearAll]  Offers "Clear all" after the chips.
 */
export function ActiveFilters({ filters, names = {}, onRemove, onClearAll, className }) {
  const active = Object.entries(filters).filter(([, value]) => value !== '')

  if (active.length === 0) return null

  return (
    <ul className={cn('flex flex-wrap items-center gap-2', className)}>
      {active.map(([field, value]) => (
        <li key={field}>
          {/* The field name is quiet and the value carries the meaning
              ("Place · Davao City"): people scan for the value. The
              accessible name is still the full description. */}
          <button
            type="button"
            onClick={() => onRemove(field)}
            aria-label={`${t('ui.chips.remove')}: ${describeFilter(field, value, names[field])}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-pill bg-panel px-3.5 text-sm ring-1 ring-border-strong transition-colors hover:bg-surface-muted pointer-coarse:h-11"
          >
            <span className="text-fg-muted">{t(`filters.field.${FIELD_LABEL[field] ?? field}`)}</span>
            <span aria-hidden="true" className="text-fg-subtle">·</span>
            <span className="font-semibold text-fg">{shortLabel(field, value, names[field])}</span>
            <X size={14} className="ml-0.5 shrink-0 text-fg-muted" aria-hidden="true" />
          </button>
        </li>
      ))}
      {onClearAll && (
        <li>
          <button type="button" onClick={onClearAll} className="inline-flex h-9 items-center px-2 text-sm font-semibold text-brand-hover hover:underline pointer-coarse:h-11">
            {t('filters.clearAll')}
          </button>
        </li>
      )}
    </ul>
  )
}

/** Which short field name each filter shows (filters.field.*). */
const FIELD_LABEL = {
  text: 'text',
  reportType: 'reportType',
  species: 'species',
  size: 'size',
  color: 'color',
  areaCode: 'place',
  cityCode: 'city',
  city: 'city',
  status: 'status',
  dateFrom: 'date',
  dateTo: 'date',
}

/** The value alone, as the chip shows it. */
function shortLabel(field, value, name) {
  switch (field) {
    case 'text':
      return `“${value}”`
    case 'reportType':
      return REPORT_TYPE_LABELS[value] ?? value
    case 'species':
      return speciesLabel(value)
    case 'size':
      return PET_SIZE_LABELS[value] ?? value
    case 'color':
      return colourLabel(value)
    case 'areaCode':
    case 'cityCode':
      return name ?? '…'
    case 'city':
      return value
    case 'status':
      return REPORT_STATUS_LABELS[value] ?? value
    case 'dateFrom':
      return name ?? t('ui.chips.from', { value: formatDate(value) })
    case 'dateTo':
      return t('ui.chips.to', { value: formatDate(value) })
    default:
      return value
  }
}
