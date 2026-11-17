import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { ListChecks } from 'lucide-react'
import { Card, CardBody, CardHeader, LoadingSkeleton } from '@/components/ui'
import { cn } from '@/utils/cn'
import { useAsync } from '@/hooks/useAsync'
import { aiService } from '@/services'
import { errorText } from '@/i18n/apiErrors'
import { t } from '@/i18n'

const KIND_ORDER = ['possible_match', 'copied_image', 'photo_quality', 'incomplete']

/**
 * Review hints for a Pet Coordinator (V2 Phase 3F): incomplete details,
 * photo-quality problems, a photo already used in another report, and a
 * strong visual match. Each says why it was raised. None of them decides
 * anything; the decision stays in the publication panel above.
 *
 * @param {Object} props
 * @param {Object} props.report
 * @param {boolean} [props.bare]  No card: secondary evidence in the Staff workbench.
 */
export function TriagePanel({ report, bare = false }) {
  const load = useCallback(() => aiService.getTriage(report.id), [report.id])
  const { data, error, isLoading } = useAsync(load)
  const flags = [...(data?.flags ?? [])].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))

  const Frame = bare ? 'section' : Card
  const Body = bare ? 'div' : CardBody
  const heading = (
    <span className="flex items-center gap-2"><ListChecks size={18} className="text-brand" aria-hidden="true" />{t('triage.title')}</span>
  )

  return (
    <Frame data-triage>
      {bare ? <h2 className="text-lg font-bold text-fg">{heading}</h2> : <CardHeader titleAs="h2" title={heading} />}
      <Body className={cn('flex flex-col gap-3', bare && 'mt-3')}>
        {isLoading && <LoadingSkeleton lines={3} />}
        {error && <p role="alert" className="text-sm text-danger">{t('triage.failed', { message: errorText(error) })}</p>}
        {data && flags.length === 0 && <p className="text-sm text-fg">{t('triage.none')}</p>}
        {flags.length > 0 && (
          <ul className="flex flex-col gap-2">
            {flags.map((flag, i) => (
              <li key={`${flag.code}-${i}`} className={cn('flex flex-col gap-0.5 rounded-control p-2.5', bare ? 'bg-panel/80' : 'border border-border')}>
                <span className="text-sm font-semibold text-fg">{t(`triage.kind.${flag.kind}`)}</span>
                {/* The server's own sentence: why this was raised. */}
                <span lang="en" className="text-sm text-fg-muted">{flag.why}</span>
                {flag.other_report_id && (
                  <Link to={`/pet/${flag.other_report_id}`} className="text-sm font-semibold text-brand underline">
                    {t('triage.openOther', { id: flag.other_report_id })}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-fg-muted">{t('triage.youDecide')}</p>
      </Body>
    </Frame>
  )
}
