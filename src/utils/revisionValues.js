import { PET_SIZE_LABELS, colourLabel, speciesLabel } from '@/constants'
import { t } from '@/i18n'

/** A stored value as a person reads it in the comparison, in the language showing. */
export function shownRevisionValue(change, value) {
  if (value === null || value === undefined || value === '') return t('revision.empty')
  if (typeof value === 'boolean') return value ? t('revision.yes') : t('revision.no')
  switch (change.field) {
    case 'lat':
    case 'lng':
      return Number(value).toFixed(5)
    case 'species':
      return speciesLabel(value)
    case 'size':
      return PET_SIZE_LABELS[value] ?? String(value)
    case 'primary_color':
    case 'secondary_color':
      return colourLabel(value)
    case 'sex':
    case 'has_collar':
      return t(`revision.values.${value}`)
    default:
      return String(value)
  }
}
