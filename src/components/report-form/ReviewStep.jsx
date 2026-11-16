import { Link } from 'react-router-dom'
import { Eye, Lock, Mail, MapPin, UserRound, UserRoundCheck } from 'lucide-react'
import { ReportPreview } from './ReportPreview'
import { t } from '@/i18n'
import { Rich } from '@/i18n/Rich'

/**
 * Step 6 — "Does this look right?" (Guided Journey, 2026-11-16).
 *
 * The report as it will appear, in the Report Detail page's own order, with an
 * Edit link per part that goes back to the step owning it, rather than twenty
 * label and value rows. Then who can see what, in one place, and the short
 * form of the disclaimer where the report is about to be sent.
 */
export function ReviewStep({ values, onEditStep }) {
  const who = [
    [UserRound, t('reportForm.journey.whoName')],
    [MapPin, t('reportForm.journey.whoArea')],
    values.showEmail ? [Mail, t('reportForm.journey.whoEmailShown')] : [Lock, t('reportForm.journey.whoEmailHidden')],
    values.allowPlatformContact && [UserRoundCheck, t('reportForm.journey.whoCoordinator')],
    [Lock, t('reportForm.journey.whoPhone')],
  ].filter(Boolean)

  return (
    <div className="flex flex-col gap-8">
      <ReportPreview values={values} large onEdit={onEditStep} />

      <section aria-labelledby="who-can-see" className="grid gap-4 rounded-card bg-seafoam/70 p-5 sm:p-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <h3 id="who-can-see" className="flex items-center gap-2 text-lg font-bold text-fg">
          <Eye size={20} className="shrink-0 text-brand" aria-hidden="true" />
          {t('reportForm.journey.whoTitle')}
        </h3>
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {who.map(([Icon, text]) => (
            <li key={text} className="flex items-start gap-2 text-sm text-fg">
              <Icon size={16} className="mt-0.5 shrink-0 text-brand-hover" aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>
      </section>

      {/* Correction 7: the short form of the disclaimer, where a report is
          about to be sent. Informational — no checkbox (docs/DECISIONS.md). */}
      <p data-submit-notice="" className="text-sm text-fg-muted">
        <Rich
          k="disclaimer.short.submit"
          tags={{
            link: (text) => (
              <Link to="/disclaimer" target="_blank" rel="noopener" className="font-semibold text-brand underline">
                {text}
              </Link>
            ),
          }}
        />
      </p>
    </div>
  )
}
