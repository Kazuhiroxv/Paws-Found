import { useId } from 'react'
import { Mail, UserRoundCheck } from 'lucide-react'
import { Textarea } from '@/components/ui'
import { REPORT_TYPES } from '@/constants'
import { cn } from '@/utils/cn'
import { VoiceInput } from './VoiceInput'
import { DESCRIPTION_MIN, LIMITS, descriptionLength } from './reportFormModel'
import { t } from '@/i18n'

/**
 * Step 5 — the story and how to reach the reporter (Guided Journey,
 * 2026-11-16).
 *
 * "Tell us what happened" rather than "Description": the same field, the same
 * 30-character minimum (counted as the server counts it) and 1,000 maximum.
 * Voice sits beside it, where people actually tell the story: what is heard is
 * added to the text, which stays editable and is never sent on its own.
 *
 * Then the two ways to be reached, each saying what it means for the
 * reporter's privacy. At least one is required, as before; a phone number is
 * never shown.
 */
export function StoryStep({ values, errors, onChange, aiOffer = null }) {
  const isFound = values.reportType === REPORT_TYPES.FOUND
  const length = descriptionLength(values.description)
  const enough = length >= DESCRIPTION_MIN

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <Textarea
          label={t('reportForm.journey.storyLabel')}
          required
          value={values.description}
          onChange={(event) => onChange('description', event.target.value)}
          error={errors.description}
          maxLength={LIMITS.description}
          rows={6}
          placeholder={isFound ? t('reportForm.place.descriptionFound') : t('reportForm.place.descriptionLost')}
          hint={
            <>
              {t('reportForm.journey.storyPrompt')}{' '}
              <span className={cn('font-semibold', enough ? 'text-fg' : 'text-fg-muted')} data-description-count>
                {t(enough ? 'reportForm.place.countEnough' : 'reportForm.place.count', { length, min: DESCRIPTION_MIN })}
              </span>
            </>
          }
        />
        <VoiceInput
          onText={(heard) => {
            const current = values.description
            onChange('description', (current ? `${current} ${heard}` : heard).slice(0, LIMITS.description))
          }}
        />
      </div>

      {aiOffer}

      <ContactChoices values={values} error={errors.contact} onChange={onChange} />
    </div>
  )
}

/** The two ways to be reached, as choices that say what they mean. */
function ContactChoices({ values, error, onChange }) {
  const id = useId()
  const choices = [
    { field: 'allowPlatformContact', icon: UserRoundCheck, title: t('reportForm.journey.coordinatorTitle'), body: t('reportForm.journey.coordinatorBody') },
    { field: 'showEmail', icon: Mail, title: t('reportForm.journey.emailTitle'), body: t('reportForm.journey.emailBody') },
  ]

  return (
    <fieldset className="flex flex-col gap-3 border-t border-border pt-7" aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}>
      <legend className="float-left mb-1 w-full text-xl font-bold tracking-tight text-fg">
        {t('reportForm.journey.reachTitle')}
        <span className="ml-0.5 text-danger" aria-hidden="true">*</span>
      </legend>
      <p id={`${id}-hint`} className="text-sm text-fg-muted">{t('reportForm.journey.reachHint')}</p>
      <div className="grid gap-3 md:grid-cols-2">
        {choices.map(({ field, icon: Icon, title, body }, index) => {
          const checked = Boolean(values[field])
          return (
            <label
              key={field}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-card p-4 transition-colors',
                'has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-brand has-[input:focus-visible]:ring-offset-2',
                checked ? 'bg-brand-soft ring-2 ring-brand' : 'bg-panel ring-1 ring-border-strong hover:bg-surface-alt',
                error && 'ring-danger/60',
              )}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(event) => onChange(field, event.target.checked)}
                aria-invalid={error && index === 0 ? true : undefined}
                className="mt-1 size-5 shrink-0 accent-[var(--color-brand-hover)]"
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="flex items-center gap-2 font-semibold text-fg">
                  <Icon size={17} className="shrink-0 text-brand" aria-hidden="true" />
                  {title}
                </span>
                <span className="text-sm text-fg-muted">{body}</span>
              </span>
            </label>
          )
        })}
      </div>
      {error && (
        <p id={`${id}-error`} className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </fieldset>
  )
}
