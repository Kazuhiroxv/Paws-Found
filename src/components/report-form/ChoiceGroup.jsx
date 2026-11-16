import { useId } from 'react'
import { cn } from '@/utils/cn'

/**
 * A question answered by one tap: radio buttons drawn as large tiles
 * (species, sex, size, collar). A real `fieldset` and `legend`, real radio
 * inputs (arrow keys move between them), the error tied to the group with
 * `aria-describedby`, and every tile at least 44px tall.
 *
 * @param {Object} props
 * @param {string} props.legend
 * @param {string} props.name  The form field, also the radio group's name.
 * @param {{ value: string, label: string }[]} props.options
 * @param {string} props.value
 * @param {(value: string) => void} props.onChange
 * @param {string} [props.error]
 * @param {boolean} [props.required]
 * @param {string} [props.hint]
 * @param {'lost'|'found'} [props.tone]
 * @param {string} [props.className]  Grid columns for the tiles.
 */
export function ChoiceGroup({ legend, name, options, value, onChange, error, required, hint, tone = 'found', className }) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined

  return (
    <fieldset className="flex min-w-0 flex-col gap-2" aria-describedby={describedBy} data-choice={name}>
      <legend className="mb-2 text-base font-semibold text-fg">
        {legend}
        {required && <span className="ml-0.5 text-danger" aria-hidden="true">*</span>}
      </legend>
      <div className={cn('grid gap-2', className ?? 'grid-cols-2 sm:grid-cols-3')}>
        {options.map((option) => {
          const checked = value === option.value
          return (
            <label
              key={option.value}
              className={cn(
                'relative flex min-h-12 cursor-pointer items-center justify-center rounded-control px-3 py-2 text-center text-[0.9375rem] font-semibold transition-colors',
                'has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-brand has-[input:focus-visible]:ring-offset-2',
                checked
                  ? tone === 'lost'
                    ? 'bg-accent-soft text-lost ring-2 ring-accent'
                    : 'bg-brand-soft text-brand-hover ring-2 ring-brand'
                  : 'bg-panel text-fg ring-1 ring-border-strong hover:bg-surface-alt',
                error && !checked && 'ring-danger/60',
              )}
            >
              <input
                type="radio"
                name={`${name}-${id}`}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                // On the radios, not the fieldset: a refused Continue focuses
                // the first invalid control, and a fieldset cannot take focus.
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
                className="sr-only"
              />
              {option.label}
            </label>
          )
        })}
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-fg-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </fieldset>
  )
}
