import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { m } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, Eye, PawPrint, Save, X } from 'lucide-react'
import { Button, Modal, RequiredNote } from '@/components/ui'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { REPORT_TYPE_LABELS, REPORT_TYPES, speciesLabel } from '@/constants'
import { categoryService, userService, petService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/utils/cn'
import { revealFirstInvalid, useRevealWhen } from '@/utils/reveal'
import { useAiMode } from '@/hooks/useAiMode'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { AiOffer } from './AiOffer'
import { OfflineKeep } from './OfflineKeep'
import { discardOffline } from '@/utils/offlineDraft'
import { JourneyRoute } from './JourneyRoute'
import { STEP_ICONS } from './stepIcons'
import { LookForStep } from './LookForStep'
import { PetStep } from './PetStep'
import { PhotosStep } from './PhotosStep'
import { PlaceStep } from './PlaceStep'
import { ReportPreview } from './ReportPreview'
import { ReviewStep } from './ReviewStep'
import { StoryStep } from './StoryStep'
import {
  STEPS,
  createEmptyValues,
  toReportInput,
  validateStep,
  valuesFromReport,
} from './reportFormModel'
import { t } from '@/i18n'
import { useLanguage } from '@/i18n/useLanguage'
import { errorText } from '@/i18n/apiErrors'
import { Rich } from '@/i18n/Rich'

const loadActiveCategories = () => categoryService.getActiveCategories()

/**
 * The steps that contain at least one required field.
 *
 * Photographs are optional — a finder often has no chance to take one — and
 * the review step only repeats what has already been entered.
 */
const STEPS_WITH_REQUIRED_FIELDS = ['pet', 'place', 'story']

/** The contact checkboxes, which are validated as one group. */
const CONTACT_FIELDS = ['allowPlatformContact', 'showEmail']

/**
 * Fields whose error is shown under a different name: the place is chosen by
 * code but its message sits on the Province and City lists, and the time's
 * three parts share one message.
 */
const ERROR_KEY_OF = {
  areaCode: 'province',
  cityCode: 'city',
  incidentTimeIncomplete: 'incidentTime',
}

/**
 * The lost/found reporting wizard.
 *
 * One component serves both report types — the fields that differ are handled
 * inside each step, because the two flows are 80% the same and two near-copies
 * would drift apart (docs/ui-inventory.md).
 *
 * Steps are validated as you leave them, so nobody is warned about fields they
 * have not reached.
 *
 * The same component handles editing: pass an existing `report` and it prefills
 * from it, saves with `updateReport`, and returns to the report instead of
 * showing the "submitted" screen. Same fields, same validation, one place to
 * change either.
 *
 * @param {Object} props
 * @param {'lost'|'found'} [props.reportType]  Required when creating.
 * @param {Object} [props.report]  Pass to edit an existing report.
 * @param {React.ReactNode} [props.guidance]  Rendered beside the step. The
 *   form owns the two-column layout rather than the page, so the step
 *   indicator can span both columns above it — which is what stops the
 *   guidance reading as an unrelated card parked next to a form.
 */
export function ReportForm({ reportType, report, draft = null, guidance }) {
  const isEditing = Boolean(report)
  // V2 Phase 3: offered on a new report only, and never when AI is off.
  const aiMode = useAiMode()
  // V2 Phase 4A: nothing pretends to be sent while offline.
  const online = useOnlineStatus()
  // The signed-in account, read once while the form opens (online), so a
  // report kept offline can be filed under it (OfflineKeep).
  const [userId, setUserId] = useState(null)
  useEffect(() => {
    if (report) return undefined
    let live = true
    userService.getCurrentUser().then((user) => { if (live) setUserId(user?.id ?? null) }).catch(() => {})
    return () => { live = false }
  }, [report])
  const [isAskingAboutPhoto, setIsAskingAboutPhoto] = useState(false)
  const navigate = useNavigate()

  const [values, setValues] = useState(() => {
    if (report) return valuesFromReport(report)
    // A saved draft carries the form's own fields; the rest start empty.
    if (draft) {
      const { id: _id, updatedAt: _updatedAt, ...saved } = draft
      return { ...createEmptyValues(draft.reportType), ...saved, photos: [] }
    }
    return createEmptyValues(reportType)
  })

  // Saved drafts (Correction 4): kept in MySQL, so a report can be finished
  // later or on another device. The id is the draft being written over.
  const [draftId, setDraftId] = useState(draft?.id ?? null)
  const [draftState, setDraftState] = useState(null)
  // What the form looked like when it opened, so Cancel can tell "changed my
  // mind before typing anything" from "about to lose ten minutes of work".
  const startingValues = useRef(values)
  const [errors, setErrors] = useState({})
  const [stepIndex, setStepIndex] = useState(0)
  // Which way the last move went, so a step slides in from the side it comes
  // from: forward from the right, back from the left. Recorded during render
  // (the React pattern for state derived from a change), never in an effect.
  const [shownIndex, setShownIndex] = useState(0)
  const [direction, setDirection] = useState(1)
  if (shownIndex !== stepIndex) {
    setDirection(stepIndex > shownIndex ? 1 : -1)
    setShownIndex(stepIndex)
  }
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)
  const [photoWarning, setPhotoWarning] = useState(null)
  const [createdReport, setCreatedReport] = useState(null)
  // Phones and tablets: the live preview opens as a sheet.
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)

  // Species come from the managed category list, not a hard-coded constant, so
  // a category an administrator adds is immediately fileable against.
  const { data: categories } = useAsync(loadActiveCategories)

  // The five seeded kinds in the language showing; one an administrator
  // added keeps its stored name (Correction 7).
  const speciesOptions = (categories ?? [])
    .map((category) => ({ value: category.id, label: speciesLabel(category.id, category.label) }))
    // The common kinds first (Guided Journey: they are tap choices now), any
    // kind an administrator added after them, and Other always last.
    .sort((a, b) => speciesRank(a.value) - speciesRank(b.value) || a.label.localeCompare(b.label))

  // The messages beside the fields are written when a step is checked. When
  // the language changes while some are showing, the same fields are checked
  // again so the messages come back in the new language (Correction 7) —
  // during render, as React recommends for state that follows another value.
  const { language } = useLanguage()
  const [errorsLanguage, setErrorsLanguage] = useState(language)
  if (errorsLanguage !== language) {
    setErrorsLanguage(language)
    if (Object.keys(errors).length > 0) {
      const fresh = validateStep(STEPS[stepIndex].id, values)
      setErrors(Object.fromEntries(Object.keys(errors).filter((key) => fresh[key]).map((key) => [key, fresh[key]])))
    }
  }

  const headingRef = useRef(null)
  const step = STEPS[stepIndex]
  const isLastStep = stepIndex === STEPS.length - 1

  // Move focus to the new step's heading, or a keyboard user is left at the
  // bottom of the form with no idea the page changed.
  useEffect(() => {
    headingRef.current?.focus()
  }, [stepIndex])

  // A refused Next or Submit takes the person to the first field that refused
  // it, not just the step heading — the problem may be a long way down. A
  // counter rather than the errors themselves, so this runs on a refusal and
  // not every time a fixed field clears its own error. Declared after the
  // effect above so that, when a submit jumps back to an earlier step, the
  // invalid field wins over the heading.
  const formAreaRef = useRef(null)
  const [refusals, setRefusals] = useState(0)
  useEffect(() => {
    if (refusals) revealFirstInvalid(formAreaRef.current)
  }, [refusals])

  const handleChange = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }))
    // Clear a field's error as soon as it is touched, rather than making the
    // reporter press Next again to find out whether they fixed it.
    // The contact choices share one error: ticking any of the three answers
    // it, so touching any of them clears it.
    const key = CONTACT_FIELDS.includes(field) ? 'contact' : (ERROR_KEY_OF[field] ?? field)
    setErrors((current) => {
      if (!current[key]) return current
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  const goToStep = (index) => {
    setErrors({})
    setStepIndex(index)
  }

  /**
   * Enter, inside a single-line field, moves to the next step.
   *
   * The wizard is not a `<form>`, so until now Enter did nothing at all —
   * which is its own kind of broken: somebody finishes typing, presses Enter
   * out of habit, and the page sits there.
   *
   * Three deliberate exclusions:
   *   * the review step, where Enter would file the report. Submitting is a
   *     decision, and it stays a deliberate click.
   *   * textareas, where Enter is a new line and always should be.
   *   * buttons and links, which have their own Enter behaviour already.
   */
  const handleKeyDown = (event) => {
    if (event.key !== 'Enter' || isLastStep || isSubmitting) return

    const target = event.target
    if (!(target instanceof HTMLInputElement)) return

    event.preventDefault()
    handleNext()
  }

  const handleNext = () => {
    const stepErrors = validateStep(step.id, values)
    setErrors(stepErrors)
    if (Object.keys(stepErrors).length > 0) {
      setRefusals((count) => count + 1)
      return
    }

    // A new lost report with no photo gets one gentle question. Photos stay
    // optional: somebody may have none to hand at 2am. Not asked of a finder,
    // who may not have had the chance to take one, and not on an edit, where
    // the owner has already been asked once.
    if (
      step.id === 'photos' &&
      !isEditing &&
      values.reportType === REPORT_TYPES.LOST &&
      values.photos.length === 0 &&
      !isAskingAboutPhoto
    ) {
      setIsAskingAboutPhoto(true)
      return
    }

    setStepIndex((index) => Math.min(index + 1, STEPS.length - 1))
  }

  /**
   * Leave without filing anything.
   *
   * Confirms only when something has actually been typed — an empty form has
   * nothing to lose and a dialog over it is just a second click. `window.confirm`
   * rather than ConfirmDialog: this is the one case where the answer has to
   * arrive before the navigation does, and a real report wizard is not the
   * place to invent a modal state machine for it.
   */
  const continueWithoutPhoto = () => {
    setIsAskingAboutPhoto(false)
    setStepIndex((index) => Math.min(index + 1, STEPS.length - 1))
  }

  const handleCancel = () => {
    const untouched = JSON.stringify(values) === JSON.stringify(startingValues.current)
    if (untouched || window.confirm(t('reportForm.discard'))) {
      navigate(isEditing ? `/pet/${report.id}` : '/')
    }
  }

  /**
   * Save the form as it stands, complete or not. The server checks only that
   * what is there is real (a listed colour, a place from the list, a real
   * date); completeness is for Submit for review.
   *
   * Photographs are not kept with a draft — they are uploaded only with the
   * report itself — and the confirmation says so when there are some.
   */
  const handleSaveDraft = async () => {
    // Kinds, not sentences: the words are chosen when shown, in the
    // language showing.
    setDraftState({ kind: 'saving' })
    try {
      const saved = await petService.saveDraft(values, draftId)
      setDraftId(saved.id)
      // So a reload, or the link, opens this draft again. Not a navigation:
      // the form, its step and its photographs stay as they are.
      window.history.replaceState(window.history.state, '', `?draft=${saved.id}`)
      setDraftState({ kind: 'saved', withPhotos: values.photos.length > 0 })
    } catch (caught) {
      setDraftState({
        kind: 'failed',
        detail: errorText(caught),
      })
    }
  }

  const handleSubmit = async () => {
    // Re-check every step, in case someone jumped back and emptied a field.
    for (const candidate of STEPS) {
      const stepErrors = validateStep(candidate.id, values)
      if (Object.keys(stepErrors).length > 0) {
        setErrors(stepErrors)
        setStepIndex(STEPS.indexOf(candidate))
        setRefusals((count) => count + 1)
        return
      }
    }

    setIsSubmitting(true)
    setSubmitError(null)

    try {
      if (isEditing) {
        // Details first; if that fails nothing else is attempted and the error
        // shows here. Then the photos, whose failure is carried to the report
        // page rather than hidden: the details did save, and the owner should
        // know exactly which part did not.
        const saved = await petService.updateReport(report.id, toReportInput(values, report.reporterId))

        let photoWarning = null
        try {
          await petService.saveEditedPhotos(report.id, report.photos, values.photos)
        } catch (photoFailed) {
          photoWarning = errorText(photoFailed)
        }

        // Straight back to the report — an "edited!" screen would just be an
        // extra click between them and the thing they were fixing.
        // A published report's changes wait for review: the report page says so.
        const revisionSaved = Boolean(saved.pendingRevision)
        navigate(`/pet/${report.id}`, photoWarning || revisionSaved ? { state: { photoWarning, revisionSaved } } : undefined)
        return
      }

      const user = await userService.getCurrentUser()
      // A draft being submitted is deleted by the server in the same step.
      const created = await petService.createReport(toReportInput(values, user.id), draftId)

      // The photographs go up separately, once the report has an id. A failure
      // here is reported on its own rather than as a failed submission: the
      // report exists and is searchable, and saying otherwise would send
      // somebody away thinking they still have to file it.
      try {
        await petService.uploadReportPhotos(created.id, values.photos)
      } catch (uploadFailed) {
        setPhotoWarning(
          errorText(uploadFailed),
        )
      }

      // Sent: a copy kept on this device for it is no longer needed.
      discardOffline(user.id, values.reportType)
      setCreatedReport(created)
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught : new Error(String(caught)))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (createdReport) {
    return <SubmissionSuccess report={createdReport} values={values} photoWarning={photoWarning} />
  }

  const isLost = values.reportType === REPORT_TYPES.LOST
  const isReview = step.id === 'review'
  const StepIcon = STEP_ICONS[step.id]
  // The assistant, where it helps: on a new report, never when AI is off.
  const offerAi = !isEditing && aiMode !== 'off'
  // On the dark action band, a found report's main button is seafoam (teal on
  // deep teal would vanish); a lost report's is amber.
  const mainButton = cn('px-6', !isLost && 'border-transparent bg-seafoam-strong! text-brand-deep! hover:bg-seafoam!')

  return (
    // onKeyDown on the wrapper rather than on each field: one rule, in one
    // place, for every control the wizard will ever contain.
    //
    // The Guided Journey (2026-11-16, Kyle and Elara's mockup): the route
    // across the top, the step on the left and the report taking shape on
    // the right, and the actions in a deep-teal band that stays in reach.
    <div ref={formAreaRef} className="flex flex-col gap-5 sm:gap-7" onKeyDown={handleKeyDown}>
      <JourneyRoute steps={STEPS} currentIndex={stepIndex} lost={isLost} />
      {!isEditing && online && (
        <OfflineKeep userId={userId} reportType={values.reportType} values={values} online={online} onRestore={(kept) => { setValues(kept); setStepIndex(0) }} />
      )}

      <div className={cn('grid items-start gap-6 lg:gap-8', !isReview && 'lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]')}>
        <section aria-labelledby="step-heading" className="min-w-0 rounded-[1.75rem] bg-panel/95 p-5 shadow-card ring-1 ring-black/5 sm:p-8 lg:p-10">
          {/* Read out, not shown: the route above already says it. */}
          <p className="sr-only">{t('reportForm.stepOf', { step: stepIndex + 1, total: STEPS.length })}</p>
          {/* Each step slides in from the side it comes from. Keyed by the step,
              so only a move between steps replays it; MotionConfig drops the
              slide for anyone who asked for reduced motion. */}
          <m.div
            key={step.id}
            initial={{ opacity: 0, x: direction * 28 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          >
          <h2
            id="step-heading"
            ref={headingRef}
            tabIndex={-1}
            className="flex items-start gap-3 text-[1.625rem] leading-tight font-bold tracking-tight text-balance text-fg outline-none sm:text-[2.25rem]"
          >
            {StepIcon && (
              <StepIcon
                size={34}
                strokeWidth={2.2}
                className={cn('mt-0.5 hidden shrink-0 sm:block', isLost ? 'text-accent' : 'text-brand')}
                aria-hidden="true"
              />
            )}
            <span>
              <Rich
                k={stepHeadingKey(step.id, values)}
                vars={{ name: values.petName.trim() }}
                tags={{
                  b: (text) => (
                    <span className={cn('underline decoration-4 underline-offset-[0.2em]', isLost ? 'decoration-accent' : 'decoration-brand/50')}>
                      {text}
                    </span>
                  ),
                }}
              />
            </span>
          </h2>
          <p className="mt-2 max-w-2xl text-fg-muted sm:text-lg">{t(`reportForm.hints.${step.id}`)}</p>
          {/* Only on the steps that actually have a required field. */}
          {STEPS_WITH_REQUIRED_FIELDS.includes(step.id) && <RequiredNote className="mt-1 text-sm text-fg-muted" />}

          <div className="mt-7 flex flex-col gap-6">
            {step.id === 'photos' && (
              <PhotosStep
                values={values}
                onChange={handleChange}
                isEditing={isEditing}
                aiOffer={offerAi && <AiOffer source="photo" values={values} onChange={handleChange} mode={aiMode} />}
                petCheck={aiMode !== 'off'}
              />
            )}
            {step.id === 'pet' && <PetStep values={values} errors={errors} onChange={handleChange} speciesOptions={speciesOptions} />}
            {step.id === 'lookFor' && <LookForStep values={values} errors={errors} onChange={handleChange} />}
            {step.id === 'place' && <PlaceStep values={values} errors={errors} onChange={handleChange} />}
            {step.id === 'story' && (
              <StoryStep
                values={values}
                errors={errors}
                onChange={handleChange}
                aiOffer={offerAi && <AiOffer source="words" values={values} onChange={handleChange} mode={aiMode} />}
              />
            )}
            {isReview && <ReviewStep values={values} onEditStep={(id) => goToStep(STEPS.findIndex((item) => item.id === id))} />}

            {Object.keys(errors).length > 0 && (
              <p role="alert" className="text-sm font-semibold text-danger">
                {/* "Check", not "fix" or "fill in": some of these are a date in
                    the future or not enough to identify the pet, not blanks. */}
                {t('reportForm.checkFields', { count: Object.keys(errors).length })}
              </p>
            )}
            {!online && (
              <p role="status" className="text-sm font-semibold text-fg" data-offline-form>
                {t('reportForm.offline')}
              </p>
            )}
            {!isEditing && !online && (
              <OfflineKeep userId={userId} reportType={values.reportType} values={values} online={online} onRestore={setValues} />
            )}
            {submitError && (
              <p role="alert" className="text-sm text-danger">
                {t('reportForm.submitFailed', { message: errorText(submitError) })}
              </p>
            )}
          </div>
          </m.div>

          {guidance && <div className="mt-8 border-t border-border pt-4">{guidance}</div>}
        </section>

        {/* The report taking shape, beside the step on a laptop. */}
        {!isReview && (
          <aside aria-labelledby="preview-heading" className="hidden rounded-[1.75rem] bg-panel/95 p-6 shadow-card ring-1 ring-black/5 lg:sticky lg:top-24 lg:block">
            <PreviewHeading />
            <div className="mt-4">
              <ReportPreview values={values} />
            </div>
          </aside>
        )}
      </div>

      {/* The actions: a deep-teal band that stays at the bottom of the screen
          while a step scrolls (UX pass), with the route running through it.
          Sticky inside the page's content, so it never covers the footer. */}
      <div className="sticky bottom-0 z-30 -mx-4 sm:mx-0 sm:pb-3">
        <div className="flex flex-wrap items-center gap-2 bg-brand-deep px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-raised sm:gap-3 sm:rounded-[1.5rem] sm:px-5 sm:pb-3">
          {stepIndex === 0 ? (
            <Button variant="secondary" onClick={handleCancel} disabled={isSubmitting} className="border-transparent px-3.5 sm:px-5">
              <X size={16} aria-hidden="true" />
              {/* Icons on a phone, so the band stays one row; the words are still read out. */}
              <span className="sr-only sm:not-sr-only">{t('common.cancel')}</span>
            </Button>
          ) : (
            <Button
              variant="secondary"
              onClick={() => setStepIndex((index) => Math.max(index - 1, 0))}
              disabled={isSubmitting}
              className="border-transparent px-3.5 sm:px-5"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">{t('common.back')}</span>
            </Button>
          )}

          {/* The route, running through the band. */}
          <span aria-hidden="true" className="mx-2 hidden flex-1 items-center gap-3 text-seafoam-strong/70 md:flex">
            <span className="flex-1 border-t-2 border-dashed border-seafoam-strong/40" />
            <PawPrint size={20} />
            <span className="flex-1 border-t-2 border-dashed border-seafoam-strong/40" />
          </span>
          <span className="flex-1 md:hidden" />

          {!isReview && (
            <Button
              variant="ghost"
              onClick={() => setIsPreviewOpen(true)}
              className="px-3 text-fg-inverted! hover:bg-fg-inverted/10! lg:hidden"
              aria-label={t('reportForm.journey.preview')}
            >
              <Eye size={18} aria-hidden="true" />
            </Button>
          )}

          {/* A new report can be put down and finished later (Correction 4). */}
          {!isEditing && (
            <Button
              variant="ghost"
              onClick={handleSaveDraft}
              disabled={isSubmitting || !online}
              isLoading={draftState?.kind === 'saving'}
              className="px-3 text-fg-inverted! ring-1 ring-fg-inverted/40 hover:bg-fg-inverted/10! sm:px-5"
            >
              <Save size={16} aria-hidden="true" />
              {/* An icon on a phone, so the band stays one row; the name is still read out. */}
              <span className="sr-only sm:not-sr-only">{t('reportForm.saveDraft')}</span>
            </Button>
          )}

          {isLastStep ? (
            <Button variant={isLost ? 'accent' : 'secondary'} onClick={handleSubmit} disabled={!online} isLoading={isSubmitting} className={mainButton}>
              <Check size={16} aria-hidden="true" />
              {submitLabel(isEditing, isSubmitting)}
            </Button>
          ) : (
            <Button variant={isLost ? 'accent' : 'secondary'} onClick={handleNext} className={mainButton}>
              {t('common.continue')}
              <ArrowRight size={16} aria-hidden="true" />
            </Button>
          )}

          {/* Announced, and in words: saved, or why not. */}
          <p
            role="status"
            data-draft-status={draftState?.kind ?? ''}
            className={cn('w-full text-sm', draftState?.kind === 'failed' ? 'font-semibold text-accent-soft' : 'text-seafoam', !draftState && 'sr-only')}
          >
            {draftMessage(draftState)}
          </p>
        </div>
      </div>

      <Modal isOpen={isPreviewOpen} onClose={() => setIsPreviewOpen(false)} placement="sheet" title={t('reportForm.journey.previewTitle')}>
        <ReportPreview values={values} />
      </Modal>

      {/* Never says a photo makes the matching faster: matching compares the
          details, not the pictures. What a photo does is let people, and a
          coordinator checking a claim, recognise the pet. */}
      <ConfirmDialog
        isOpen={isAskingAboutPhoto}
        title={t('reportForm.noPhoto.title')}
        confirmLabel={t('reportForm.noPhoto.skip')}
        cancelLabel={t('reportForm.noPhoto.add')}
        cancelVariant="primary"
        tone="secondary"
        onCancel={() => setIsAskingAboutPhoto(false)}
        onConfirm={continueWithoutPhoto}
      >
        {t('reportForm.noPhoto.body')}
      </ConfirmDialog>
    </div>
  )
}

/** The step's question, with the pet's name in it once the reporter has given one. */
function stepHeadingKey(stepId, values) {
  const named = values.reportType === REPORT_TYPES.LOST && values.petName.trim().length > 0
  switch (stepId) {
    case 'photos':
      return 'reportForm.journey.photosHeading'
    case 'pet':
      return named ? 'reportForm.journey.petHeadingNamed' : 'reportForm.journey.petHeading'
    case 'lookFor':
      return named ? 'reportForm.journey.lookForHeadingNamed' : 'reportForm.journey.lookForHeading'
    case 'place':
      if (values.reportType === REPORT_TYPES.FOUND) return 'reportForm.journey.placeHeadingFound'
      return named ? 'reportForm.journey.placeHeadingLostNamed' : 'reportForm.journey.placeHeadingLost'
    case 'story':
      return 'reportForm.journey.storyHeading'
    default:
      return 'reportForm.journey.reviewHeading'
  }
}

/** The preview column's heading, as in the mockup. */
function PreviewHeading() {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 id="preview-heading" className="flex items-center gap-2 text-xl font-bold text-fg">
          <Eye size={22} className="shrink-0 text-brand" aria-hidden="true" />
          {t('reportForm.journey.previewTitle')}
        </h2>
        <p className="text-sm text-fg-muted">{t('reportForm.journey.previewIntro')}</p>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-pill bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-hover">
        <span aria-hidden="true" className="size-2 rounded-full bg-success" />
        {t('reportForm.journey.previewLive')}
      </span>
    </div>
  )
}

const SPECIES_ORDER = ['dog', 'cat', 'bird', 'rabbit']
function speciesRank(value) {
  if (value === 'other') return 99
  const index = SPECIES_ORDER.indexOf(value)
  return index === -1 ? 50 : index
}

function submitLabel(isEditing, isSubmitting) {
  if (isEditing) return isSubmitting ? t('common.saving') : t('reportForm.saveChanges')
  // Not "Post": a Pet Coordinator reviews it before anyone else sees it.
  return isSubmitting ? t('reportForm.submitting') : t('reportForm.submit')
}

/** What the draft line says, in the language showing. */
function draftMessage(state) {
  if (!state) return ''
  if (state.kind === 'saving') return t('common.saving')
  if (state.kind === 'saved') return state.withPhotos ? t('reportForm.draftSavedPhotos') : t('reportForm.draftSaved')
  return t('reportForm.draftFailed', { message: state.detail })
}

/**
 * The wizard for a NEW report, opening a saved draft when the address says
 * `?draft=12`. Used by the Report lost and Report found pages.
 */
export function NewReportForm({ reportType, guidance }) {
  const [params] = useSearchParams()
  const requested = params.get('draft')
  const loadDraft = useCallback(
    () => (requested ? petService.getDraft(requested) : Promise.resolve(null)),
    [requested],
  )
  const { data: draft, error, isLoading } = useAsync(loadDraft)

  if (requested && isLoading) {
    return <p className="text-fg-muted">{t('reportForm.openingDraft')}</p>
  }
  if (requested && (error || !draft)) {
    return (
      <p role="alert" className="text-fg">
        {t('reportForm.draftGone')}{' '}
        <Link to="/dashboard/reports" className="font-semibold text-brand underline">
          {t('reportForm.seeMyReports')}
        </Link>
        .
      </p>
    )
  }
  if (draft && draft.reportType !== reportType) {
    return (
      <p role="alert" className="text-fg">
        {t('reportForm.draftOtherType', { type: REPORT_TYPE_LABELS[draft.reportType] ?? draft.reportType })}{' '}
        <Link to={`/report/${draft.reportType}?draft=${draft.id}`} className="font-semibold text-brand underline">
          {t('reportForm.openThere')}
        </Link>
        .
      </p>
    )
  }

  return <ReportForm key={draft?.id ?? 'new'} reportType={reportType} draft={draft} guidance={guidance} />
}

/**
 * The journey's destination (Guided Journey, 2026-11-16): the route arrives
 * at "Submitted", with the reporter's own photo and the plain next steps.
 * Never "your report is now live" (Correction 4), and never a promise that
 * the pet will be found or matched.
 */
function SubmissionSuccess({ report, values, photoWarning }) {
  const isLost = report.reportType === REPORT_TYPES.LOST
  const photo = values.photos.find((item) => item.isPrimary) ?? values.photos[0]
  const name = (isLost && values.petName.trim()) || t('common.nameUnknown', { species: speciesLabel(values.species) })

  // This replaces the whole wizard, and Submit was at the bottom of its
  // longest step: without this the confirmation sat out of sight (defense).
  const confirmationRef = useRevealWhen(true)

  return (
    <section
      ref={confirmationRef}
      tabIndex={-1}
      aria-labelledby="submitted-heading"
      className="relative isolate scroll-mt-24 overflow-hidden rounded-[1.75rem] bg-panel/95 p-6 shadow-card ring-1 ring-black/5 outline-none sm:p-10"
    >
      {/* The route, arrived. */}
      {/* Bold pass: the route draws itself to the finish, then the tick arrives. */}
      <div aria-hidden="true" className="mb-8 flex items-center gap-3">
        <span className="relative h-[3px] flex-1 overflow-hidden rounded-pill bg-brand/15">
          <span className="success-route absolute inset-0 origin-left rounded-pill bg-brand" />
        </span>
        <PawPrint size={22} className="success-paw text-brand" />
        <span className="relative h-[3px] flex-1 overflow-hidden rounded-pill bg-brand/15">
          <span className="success-route absolute inset-0 origin-left rounded-pill bg-brand" style={{ animationDelay: '0.9s' }} />
        </span>
        <span className="relative flex size-14 items-center justify-center">
          <span className={cn('arrival-pulse absolute inset-0 rounded-full', isLost ? 'bg-accent' : 'bg-brand')} />
          <span className={cn('success-check relative flex size-full items-center justify-center rounded-full shadow-raised ring-4', isLost ? 'bg-accent text-fg ring-accent-soft' : 'bg-brand text-fg-inverted ring-brand-soft')}>
            <Check size={26} strokeWidth={2.8} />
          </span>
        </span>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
        <div className="relative -rotate-2 overflow-hidden rounded-card bg-surface-muted shadow-raised ring-[10px] ring-white transition-transform duration-500 hover:rotate-0 motion-reduce:transition-none">
          {photo?.url ? (
            <>
              <img src={photo.url} alt="" aria-hidden="true" className="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-2xl" />
              <img src={photo.url} alt={photo.alt || t('reportForm.review.photoAlt')} className="relative aspect-4/3 w-full object-contain" />
            </>
          ) : (
            <p className="flex aspect-4/3 items-center justify-center text-fg-muted">{t('reportForm.journey.noPhotosYet')}</p>
          )}
        </div>

        <div className="flex flex-col gap-5">
          <div>
            <h2 id="submitted-heading" className="text-[2.2rem] leading-tight font-extrabold tracking-tight text-brand-deep sm:text-[2.8rem]">
              {t('reportForm.success.title')}
            </h2>
            <p className="mt-1 text-lg text-fg-muted">{name}</p>
          </div>

          {/* The report saved; only the photographs did not. Said plainly. */}
          {photoWarning && (
            <p role="alert" className="rounded-control bg-accent-soft px-3 py-2 text-sm text-fg">
              {t('reportForm.success.photoWarning', { message: photoWarning })}
            </p>
          )}

          <p className="text-fg">{t('reportForm.success.body')}</p>

          <div>
            <h3 className="font-semibold text-fg">{t('reportForm.journey.nextTitle')}</h3>
            <ol className="mt-2 flex flex-col gap-2">
              {[t('reportForm.journey.next1'), t('reportForm.journey.next2'), isLost ? t('reportForm.journey.next3Lost') : t('reportForm.journey.next3Found')].map((line, index) => (
                <li key={line} className="flex items-start gap-3 text-fg">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand-hover">{index + 1}</span>
                  <span className="pt-0.5">{line}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button as={Link} to={`/pet/${report.id}`} size="lg">
              {t('reportForm.success.view')}
            </Button>
            <Button as={Link} to="/dashboard/reports" variant="secondary" size="lg">
              {t('reportForm.success.myReports')}
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
