import { useCallback, useEffect, useState } from 'react'
import { Eye, ScanSearch } from 'lucide-react'
import { Button, Card, CardBody, CardHeader, LoadingSkeleton } from '@/components/ui'
import { MatchPairCard } from '@/components/MatchComparison'
import { REPORT_TYPES, speciesLabel } from '@/constants'
import photoPlaceholder from '@/assets/pet-photo-placeholder.png'
import { useAsync } from '@/hooks/useAsync'
import { aiService, petService } from '@/services'
import { errorText } from '@/i18n/apiErrors'
import { t } from '@/i18n'

const SIGNAL_KEYS = ['species', 'location', 'breed', 'color', 'size', 'date', 'characteristics']

/**
 * Possible visual matches (V2 Phase 3C), for the reporter, Pet Coordinators
 * and administrators on a published report.
 *
 * The server keeps V1's gates (opposite type, same species, a date and
 * distance window) and only then compares photographs. Each candidate shows
 * two separate numbers, never merged: the visual similarity and V1's
 * traditional score. "Compare side by side" opens the same comparison card
 * the match queues use. Similarity is about how the photos look, not who the
 * animal is: the card says so.
 *
 * Report Detail (2026-11-16) shows it inline, inside the page's one
 * "Possible matches" section (`bare`): it hands its candidates to the page
 * (`onLoaded`), which puts each pairing's visual similarity on the pairing
 * itself, and lists only the reports not already paired (`hidePaired`), so
 * no pair appears twice.
 *
 * @param {Object} props
 * @param {Object} props.report  The report being viewed (frontend shape).
 * @param {boolean} [props.bare]  No card of its own; a subsection with an h3.
 * @param {boolean} [props.hidePaired]  Leave out candidates already a possible match.
 * @param {(candidates: Object[]) => void} [props.onLoaded]
 */
export function VisualMatchesPanel({ report, bare = false, hidePaired = false, onLoaded }) {
  const load = useCallback(async () => {
    const result = await aiService.getVisualMatches(report.id)
    const reports = await Promise.all(result.candidates.map((c) => petService.getReportById(c.report_id).catch(() => null)))
    return { ...result, candidates: result.candidates.map((c, i) => ({ ...c, report: reports[i] })).filter((c) => c.report) }
  }, [report.id])
  const { data, error, isLoading } = useAsync(load)
  const [open, setOpen] = useState(null)

  useEffect(() => {
    if (data) onLoaded?.(data.candidates)
  }, [data, onLoaded])

  const shown = (data?.candidates ?? []).filter((c) => !(hidePaired && c.paired))

  const body = (
      <>
        <p className="text-sm text-fg-muted">{t('visual.intro', { days: data?.gates?.max_day_gap ?? 30, km: data?.gates?.max_km ?? 25 })}</p>
        {isLoading && <LoadingSkeleton lines={3} />}
        {error && <p role="alert" className="text-sm text-danger">{t('visual.failed', { message: errorText(error) })}</p>}
        {data && data.candidates.length > 0 && shown.length === 0 && (
          <p className="text-sm text-fg">{t('detail.similarAllPaired')}</p>
        )}
        {data && data.candidates.length === 0 && (
          <p className="text-sm text-fg">{t(data.reason ? `visual.reason.${data.reason}` : 'visual.none', { checked: data.checked ?? 0 })}</p>
        )}
        {shown.map((c) => {
          const [lost, found] = report.reportType === REPORT_TYPES.LOST ? [report, c.report] : [c.report, report]
          const match = {
            id: `visual-${c.report_id}`,
            status: 'suggested',
            score: c.traditional?.score ?? 0,
            signals: (c.traditional?.signals ?? []).map((s) => ({
              key: s.key,
              get label() { return SIGNAL_KEYS.includes(s.key) ? t(`matching.signal.${s.key}`) : s.key },
              matched: s.matched,
              detail: s.detail ?? '',
            })),
          }
          return (
            <div key={c.report_id} className="flex flex-col gap-2 rounded-control border border-border p-3">
              {/* Photo-led like the possible matches above (UX pass). */}
              <div className="flex flex-wrap items-center gap-3">
                <img
                  src={(c.report.photos?.find((p) => p.isPrimary) ?? c.report.photos?.[0])?.url ?? photoPlaceholder}
                  alt=""
                  className="size-14 shrink-0 rounded-control object-cover"
                />
                <p className="min-w-0 flex-1 text-sm font-semibold text-fg">
                  {t('visual.candidate', { id: c.report_id, name: c.report.petName
                    || [t(`labels.reportType.${c.report.reportType}`), speciesLabel(c.report.species)].filter(Boolean).join(' · ') })}
                  {c.paired && (
                    <span className="mt-1 block w-fit rounded-pill bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-hover">
                      {t('visual.alreadyPaired')}
                    </span>
                  )}
                </p>
                <Button type="button" size="sm" variant="secondary" className="w-full sm:w-auto" onClick={() => setOpen(open === c.report_id ? null : c.report_id)}
                  aria-expanded={open === c.report_id}>
                  <Eye size={14} aria-hidden="true" />
                  {open === c.report_id ? t('visual.hide') : t('visual.compare')}
                </Button>
              </div>
              <Scores candidate={c} />
              {open === c.report_id && (
                <MatchPairCard match={match} lost={lost} found={found} headingAs="h3"
                  badge={<span className="text-sm font-semibold text-brand">{t('visual.badge')}</span>}>
                  <Scores candidate={c} large />
                </MatchPairCard>
              )}
            </div>
          )
        })}
        {shown.length > 0 && <p className="text-xs text-fg-muted">{t('visual.notIdentity')}</p>}
      </>
  )

  if (bare) {
    return (
      <section data-visual-matches aria-labelledby="visual-matches-heading" className="flex flex-col gap-3">
        <h3 id="visual-matches-heading" className="text-lg font-semibold text-fg">{t('detail.otherSimilar')}</h3>
        {body}
      </section>
    )
  }

  return (
    <Card data-visual-matches>
      <CardHeader titleAs="h2" title={
        <span className="flex items-center gap-2"><ScanSearch size={18} className="text-brand" aria-hidden="true" />{t('visual.title')}</span>
      } />
      <CardBody className="flex flex-col gap-3">{body}</CardBody>
    </Card>
  )
}

/** The two numbers, side by side and separate. */
function Scores({ candidate, large = false }) {
  return (
    <dl className={large ? 'grid gap-3 rounded-control bg-surface-alt p-3 sm:grid-cols-2' : 'flex flex-wrap gap-x-6 gap-y-1 text-sm'}>
      <div>
        <dt className="text-fg-muted">{t('visual.similarity')}</dt>
        <dd className={large ? 'text-2xl font-semibold text-fg tabular-nums' : 'font-semibold text-fg tabular-nums'}>
          {candidate.visual_similarity}%
          <span className="ml-2 text-xs font-normal text-fg-muted">{t(`visual.basis.${candidate.visual_basis}`)}</span>
        </dd>
      </div>
      <div>
        <dt className="text-fg-muted">{t('visual.traditional')}</dt>
        <dd className={large ? 'text-2xl font-semibold text-fg tabular-nums' : 'font-semibold text-fg tabular-nums'}>
          {candidate.traditional ? t('visual.outOf', { score: candidate.traditional.score }) : '—'}
        </dd>
      </div>
    </dl>
  )
}
