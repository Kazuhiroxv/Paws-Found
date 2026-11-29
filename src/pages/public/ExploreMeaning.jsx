import { Sparkles, Undo2, X } from 'lucide-react'
import { cn } from '@/utils/cn'
import { t } from '@/i18n'

/**
 * Search by meaning (V2, 29 Nov 2026): the button beside Explore's search,
 * which turns the sentence in the box into Explore's own filters, and the
 * line under the search that says what happened.
 *
 * The filters it set show as the usual chips, so a wrong one is removed the
 * usual way; Undo puts back the filters from before. Whether AI or plain word
 * rules read the sentence is said in words (api/search_assistant.php).
 */
export function MeaningButton({ reading, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={reading}
      aria-label={t('explore.meaning.buttonLabel')}
      title={t('explore.meaning.buttonLabel')}
      className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-control px-3 text-sm font-bold text-brand-deep ring-1 ring-border-strong transition-colors hover:bg-seafoam disabled:opacity-60"
    >
      <Sparkles size={16} aria-hidden="true" className={cn(reading && 'motion-safe:animate-pulse')} />
      <span className="hidden sm:inline">{reading ? t('explore.meaning.reading') : t('explore.meaning.button')}</span>
    </button>
  )
}

/**
 * @param {Object} props
 * @param {{status: string, sentence?: string, basis?: string, canUndo?: boolean}|null} props.state
 * @param {() => void} props.onUndo
 * @param {() => void} props.onDismiss
 */
export function MeaningNotice({ state, onUndo, onDismiss }) {
  const message =
    state?.status === 'done' ? t(`explore.meaning.${state.basis === 'ai' ? 'ai' : 'rules'}`, { sentence: state.sentence })
      : state?.status === 'none' ? t('explore.meaning.none', { sentence: state.sentence })
        : state?.status === 'error' ? t('explore.meaning.error')
          : state?.status === 'empty' ? t('explore.meaning.empty')
            : null
  return (
    <div aria-live="polite" className="max-w-3xl empty:-mt-4 lg:max-w-[52%]">
      {message && (
        <div className="flex items-start gap-2.5 rounded-control bg-panel/90 p-3 text-sm text-fg ring-1 ring-border">
          <Sparkles size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand" />
          <div className="min-w-0 flex-1">
            <p>{message}</p>
          </div>
          {state.canUndo && (
            <button type="button" onClick={onUndo} className="inline-flex min-h-6 shrink-0 items-center gap-1 font-bold text-brand-hover underline underline-offset-4">
              <Undo2 size={14} aria-hidden="true" />
              {t('explore.meaning.undo')}
            </button>
          )}
          <button type="button" onClick={onDismiss} aria-label={t('explore.meaning.dismiss')} className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-surface">
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}
