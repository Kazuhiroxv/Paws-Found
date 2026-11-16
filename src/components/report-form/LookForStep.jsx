import { Search } from 'lucide-react'
import { Input, Textarea } from '@/components/ui'
import { REPORT_TYPES } from '@/constants'
import { cn } from '@/utils/cn'
import { ChoiceGroup } from './ChoiceGroup'
import { LIMITS, OTHER_SPECIES } from './reportFormModel'
import { t } from '@/i18n'

/**
 * Step 3 — what makes this pet recognisable (Guided Journey, 2026-11-16).
 *
 * The free-text markings get a step of their own because they are what
 * possible matches are built from. Beside them, the words as they will appear
 * on the report under LOOK FOR, exactly as typed: never split into invented
 * traits. A found report also asks about a collar (required, as before) and
 * the pet's condition (optional).
 */
export function LookForStep({ values, errors, onChange }) {
  const isFound = values.reportType === REPORT_TYPES.FOUND

  return (
    <div className="flex flex-col gap-7">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
        <div className="flex flex-col gap-2">
          {/* The breed-or-feature rule, said before it can fail. */}
          {values.species !== OTHER_SPECIES && !values.breed && (
            <p className="text-sm text-fg">{t('reportForm.details.breedOrFeature')}</p>
          )}
          <Textarea
            label={t('reportForm.journey.lookForLabel')}
            value={values.distinctiveMarkings}
            onChange={(event) => onChange('distinctiveMarkings', event.target.value)}
            error={errors.distinctiveMarkings}
            maxLength={LIMITS.distinctiveMarkings}
            rows={5}
            placeholder={t('reportForm.details.featuresPlaceholder')}
            hint={t('reportForm.journey.lookForExamples')}
          />
        </div>

        {/* How the words will read on the report: the same tag and panel. */}
        <figure aria-hidden="true" className="relative pt-3">
          <figcaption className="mb-3 text-sm text-fg-muted">{t('reportForm.journey.lookForPreview')}</figcaption>
          <span className="absolute top-9 left-4 z-10 inline-flex -rotate-2 items-center gap-1.5 rounded-pill bg-brand-hover px-3 py-1 text-xs font-bold tracking-[0.08em] text-fg-inverted uppercase shadow-card">
            <Search size={13} />
            {t('detail.lookFor')}
          </span>
          <p
            className={cn(
              'mt-3 rounded-[1.6rem_0.9rem_1.6rem_0.8rem] px-5 pt-7 pb-5 text-lg leading-snug font-medium',
              isFound ? 'bg-seafoam-strong/60' : 'bg-accent-soft',
              values.distinctiveMarkings ? 'text-fg' : 'text-fg-subtle',
            )}
          >
            {values.distinctiveMarkings || t('reportForm.journey.lookForExamples')}
          </p>
        </figure>
      </div>

      {isFound && (
        <fieldset className="flex flex-col gap-5 border-t border-border pt-6">
          <legend className="float-left mb-1 w-full text-lg font-semibold text-fg">{t('reportForm.journey.foundTitle2')}</legend>
          <div className="grid gap-6 md:grid-cols-2">
            <ChoiceGroup
              legend={t('reportForm.details.collar')}
              name="hasCollar"
              required
              value={values.hasCollar}
              error={errors.hasCollar}
              className="grid-cols-3"
              options={[
                { value: 'yes', label: t('common.yes') },
                { value: 'no', label: t('common.no') },
                { value: 'unknown', label: t('common.notSure') },
              ]}
              onChange={(next) => onChange('hasCollar', next)}
            />
            <Input
              label={t('reportForm.details.condition')}
              value={values.condition}
              onChange={(event) => onChange('condition', event.target.value)}
              maxLength={LIMITS.condition}
              placeholder={t('reportForm.details.conditionPlaceholder')}
              hint={t('reportForm.details.conditionHint')}
            />
          </div>
        </fieldset>
      )}
    </div>
  )
}
