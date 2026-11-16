import { useCallback, useState } from 'react'
import { Input, Select } from '@/components/ui'
import { PET_SEX_LABELS, PET_SIZE_LABELS, REPORT_TYPES, colourLabel } from '@/constants'
import { referenceService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { optionsFromLabels } from '@/utils/options'
import { ChoiceGroup } from './ChoiceGroup'
import { LIMITS, OTHER_SPECIES } from './reportFormModel'
import { t } from '@/i18n'

const loadColours = () => referenceService.getColours()

/** The breed select's value for "it is not in the list — let me type it". */
const TYPED_BREED = '__typed__'

/**
 * Step 2 — the pet (Guided Journey, 2026-11-16).
 *
 * Its name (lost reports), then the questions answered by a tap: what kind,
 * male or female, how big. Breed and colours stay lists: there are too many
 * to tap through, and the colour list is kept exactly as it is until the
 * colour and pattern guide is designed (it mixes colours with patterns such
 * as Brindle and Calico, so swatches would misrepresent them).
 *
 * The kinds of animal come from the managed category list, never a fixed
 * one, so a kind an administrator adds appears here too.
 */
export function PetStep({ values, errors, onChange, speciesOptions = [] }) {
  const isFound = values.reportType === REPORT_TYPES.FOUND
  const tone = isFound ? 'found' : 'lost'
  const { data: colours } = useAsync(loadColours)
  const colourOptions = (colours ?? []).map((colour) => ({ value: colour.name, label: colourLabel(colour.name) }))
  const saysOther = values.primaryColor === 'Other' || values.secondaryColor === 'Other'

  return (
    <div className="flex flex-col gap-7">
      {!isFound && (
        <Input
          label={t('reportForm.details.petName')}
          required
          value={values.petName}
          onChange={(event) => onChange('petName', event.target.value)}
          error={errors.petName}
          maxLength={LIMITS.petName}
          placeholder={t('reportForm.details.petNamePlaceholder')}
          hint={t('reportForm.details.petNameHint')}
        />
      )}

      <ChoiceGroup
        legend={t('reportForm.journey.kindOfPet')}
        name="species"
        required
        tone={tone}
        value={values.species}
        error={errors.species}
        className="grid-cols-3 sm:grid-cols-5"
        options={speciesOptions}
        onChange={(next) => {
          // A breed belongs to one species, so changing the species clears it.
          if (next !== values.species) onChange('breed', '')
          onChange('species', next)
        }}
      />

      {/* The same `breed` value either way; for "Other" it names the animal. */}
      {values.species === OTHER_SPECIES ? (
        <Input
          label={t('reportForm.details.specify')}
          required
          value={values.breed}
          onChange={(event) => onChange('breed', event.target.value)}
          maxLength={LIMITS.breed}
          placeholder={t('reportForm.details.specifyPlaceholder')}
          error={errors.breed}
        />
      ) : (
        <BreedField key={values.species} species={values.species} value={values.breed} onChange={(breed) => onChange('breed', breed)} />
      )}

      <div className="grid gap-7 md:grid-cols-2">
        <ChoiceGroup
          legend={t('reportForm.journey.sexQuestion')}
          name="sex"
          required
          tone={tone}
          value={values.sex}
          error={errors.sex}
          className="grid-cols-3"
          options={optionsFromLabels(PET_SEX_LABELS)}
          onChange={(next) => onChange('sex', next)}
        />
        <ChoiceGroup
          legend={t('reportForm.journey.sizeQuestion')}
          name="size"
          required
          tone={tone}
          value={values.size}
          error={errors.size}
          className="grid-cols-2 sm:grid-cols-4"
          options={optionsFromLabels(PET_SIZE_LABELS)}
          onChange={(next) => onChange('size', next)}
        />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-base font-semibold text-fg">{t('reportForm.journey.colourTitle')}</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Select
            label={t('reportForm.details.mainColour')}
            required
            value={values.primaryColor}
            onChange={(event) => onChange('primaryColor', event.target.value)}
            error={errors.primaryColor}
            placeholder={t('common.chooseOne')}
            options={colourOptions}
          />
          <Select
            label={t('reportForm.details.otherColour')}
            value={values.secondaryColor}
            onChange={(event) => onChange('secondaryColor', event.target.value)}
            options={[{ value: '', label: t('reportForm.details.none') }, ...colourOptions]}
            hint={t('reportForm.details.otherColourHint')}
          />
        </div>
        {saysOther && <p className="text-sm text-fg">{t('reportForm.details.otherColourNote')}</p>}
      </fieldset>
    </div>
  )
}

/**
 * Breed, chosen from the suggested breeds of the species (Correction 3).
 * "Not sure" leaves it empty; a breed that is not listed can be typed, kept on
 * this report only (pet_breeds.is_listed).
 */
function BreedField({ species, value, onChange }) {
  const loadBreeds = useCallback(() => referenceService.getBreeds(species), [species])
  const { data: breeds } = useAsync(loadBreeds)
  const listed = (breeds ?? []).map((breed) => breed.name)
  const [isTyping, setIsTyping] = useState(false)
  const showsTyped = isTyping || (Boolean(value) && breeds !== null && !listed.includes(value))

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Select
        label={t('reportForm.details.breed')}
        value={showsTyped ? TYPED_BREED : value}
        onChange={(event) => {
          const next = event.target.value
          setIsTyping(next === TYPED_BREED)
          onChange(next === TYPED_BREED ? '' : next)
        }}
        disabled={!species}
        hint={species ? t('reportForm.details.breedHint') : t('reportForm.details.speciesFirst')}
        options={[
          { value: '', label: t('common.notSure') },
          ...listed.map((name) => ({ value: name, label: name })),
          { value: TYPED_BREED, label: t('reportForm.details.notListed') },
        ]}
      />
      {showsTyped && (
        <Input
          label={t('reportForm.details.typeBreed')}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={LIMITS.breed}
          placeholder={t('reportForm.details.typeBreedPlaceholder')}
          hint={t('reportForm.details.typeBreedHint')}
        />
      )}
    </div>
  )
}
