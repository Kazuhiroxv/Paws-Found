import { REPORT_TYPES } from '@/constants'
import { t, tList } from '@/i18n'

/**
 * Tips for a good report, folded away (Guided Journey, 2026-11-16).
 *
 * This used to be a permanent sidebar of two cards beside every step, mostly
 * repeating the field hints, and on a phone it ended up after the form. Now
 * it is one disclosure at the foot of the step, for whoever wants it: the
 * five tips and the worked example of a description that is easy to match.
 */
export function ReportGuidance({ reportType }) {
  const isFound = reportType === REPORT_TYPES.FOUND
  const tips = tList(isFound ? 'reportForm.guidance.foundTips' : 'reportForm.guidance.lostTips')

  return (
    <details className="group" data-report-tips>
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand-hover">
        {t('reportForm.journey.tipsTitle')}
      </summary>
      <div className="grid gap-6 pt-3 pb-1 text-sm md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <ul className="flex list-disc flex-col gap-2 pl-5 text-fg-muted marker:text-accent-hover">
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
        <div className="flex flex-col gap-2">
          <p className="font-semibold text-fg">{t('reportForm.guidance.difference')}</p>
          <p className="text-fg-muted">
            {t('reportForm.guidance.hard')}: <span className="italic">{isFound ? t('reportForm.guidance.hardFound') : t('reportForm.guidance.hardLost')}</span>
          </p>
          <p className="text-fg">
            {t('reportForm.guidance.easy')}: <span className="italic">{isFound ? t('reportForm.guidance.easyFound') : t('reportForm.guidance.easyLost')}</span>
          </p>
          <p className="text-fg-muted">{t('reportForm.guidance.why')}</p>
          <p className="text-fg-muted">{t('reportForm.guidance.privacy')}</p>
        </div>
      </div>
    </details>
  )
}
