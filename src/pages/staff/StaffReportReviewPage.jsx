import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button, LoadingSkeleton } from '@/components/ui'
import { PublicationPanel } from '@/components/PublicationPanel'
import { TriagePanel } from '@/components/TriagePanel'
import { PUBLICATION_STATUSES, REPORT_TYPES, speciesLabel } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { useAiMode } from '@/hooks/useAiMode'
import { useWorkspaceUser } from '@/hooks/useWorkspaceUser'
import { petService } from '@/services'
import { formatRelativeTime } from '@/utils/date'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'
import { StaffHeader } from './StaffHeader'
import { ReportEvidence } from './StaffReportSummary'

/**
 * The publication workbench (Operations Desk, 2026-11-16): should this report
 * be published?
 *
 * The report on the left — photographs, what to look for, where and when,
 * the story, who filed it — and the decision on the right, with the review
 * hints as secondary evidence above the buttons. The decision itself is
 * PublicationPanel, unchanged: Approve, Not approved… with a required reason,
 * never on one's own report, sent with the version reviewed so a report
 * edited meanwhile is refused (409) rather than published unseen.
 */
export function StaffReportReviewPage() {
  const { id } = useParams()
  const viewer = useWorkspaceUser()
  const aiMode = useAiMode()
  const load = useCallback(
    () => Promise.all([petService.getReportById(id), petService.getReportsForReview()]),
    [id],
  )
  const { data, error, isLoading, reload } = useAsync(load)
  const [notice, setNotice] = useState(null)

  const back = { to: '/staff/review', label: t('staff.review.title') }

  if (isLoading && !data) {
    return (
      <div className="flex flex-col gap-6">
        <StaffHeader title={t('staff.review.title')} back={back} />
        <LoadingSkeleton lines={8} />
      </div>
    )
  }

  if (error || !data?.[0]) {
    return (
      <div className="flex flex-col gap-6">
        <StaffHeader title={t('staff.review.title')} back={back} />
        <p role="alert" className="text-sm text-danger">
          {t('staff.review.failed', { message: error ? errorText(error) : t('detail.unknown') })}
        </p>
      </div>
    )
  }

  const [report, queue] = data
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })
  const pending = report.publicationStatus === PUBLICATION_STATUSES.PENDING_REVIEW
  const next = queue.find((item) => item.id !== report.id)

  return (
    <div className="flex flex-col gap-6">
      <StaffHeader
        title={name}
        back={back}
        workload={
          pending
            ? t('staff.review.workbenchPending', {
                type: t(report.reportType === REPORT_TYPES.FOUND ? 'staff.review.foundReport' : 'staff.review.lostReport'),
                time: formatRelativeTime(report.updatedAt),
              })
            : t('staff.review.workbenchDone')
        }
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <ReportEvidence report={report} name={name} />

        <aside
          aria-label={t('staff.review.decisionColumn')}
          className="flex flex-col gap-6 rounded-[1.75rem] bg-seafoam p-5 shadow-card sm:p-6 xl:sticky xl:top-6"
        >
          <PublicationPanel
            bare
            report={report}
            viewer={viewer}
            notice={notice}
            onChanged={(message) => {
              setNotice(message)
              reload()
            }}
          />

          {aiMode !== 'off' && pending && (
            <div className="border-t border-brand/15 pt-5">
              <TriagePanel bare report={report} />
            </div>
          )}

          {!pending && (
            <div className="flex flex-wrap gap-2 border-t border-brand/15 pt-5">
              {next ? (
                <Button as={Link} to={`/staff/review/${next.id}`} className="rounded-pill">
                  {t('staff.review.next')}
                  <ArrowRight size={15} aria-hidden="true" />
                </Button>
              ) : (
                <Button as={Link} to="/staff/review" variant="secondary" className="rounded-pill">
                  {t('staff.review.backToQueue')}
                </Button>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
