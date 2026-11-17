import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { Button, LoadingSkeleton } from '@/components/ui'
import { PhotoLightbox } from '@/components/PhotoLightbox'
import { RevisionPanel } from '@/components/RevisionPanel'
import { REPORT_TYPES, speciesLabel } from '@/constants'
import { useAsync } from '@/hooks/useAsync'
import { useWorkspaceUser } from '@/hooks/useWorkspaceUser'
import { petService } from '@/services'
import { formatRelativeTime } from '@/utils/date'
import { shownRevisionValue } from '@/utils/revisionValues'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'
import { StaffHeader } from './StaffHeader'
import { ReportEvidence } from './StaffReportSummary'

/**
 * The revision workbench (Operations Desk, 2026-11-16): what did the reporter
 * change, and should it replace the published version?
 *
 * Only the changed details are compared, published value beside submitted
 * value, in neutral colours: neither side is "wrong" before the coordinator
 * decides. New photographs sit beside the published ones; they come from the
 * private photo route and stay private until approved. The rest of the report
 * is one disclosure away. The decision is RevisionPanel, unchanged: never on
 * one's own report, refused while a pairing is open, sent with the revision
 * and edit count reviewed.
 */
export function StaffRevisionReviewPage() {
  const { id } = useParams()
  const viewer = useWorkspaceUser()
  const load = useCallback(() => Promise.all([petService.getReportById(id), petService.getRevisionQueue()]), [id])
  const { data, error, isLoading, reload } = useAsync(load)
  const [notice, setNotice] = useState(null)
  const back = { to: '/staff/revisions', label: t('nav.revisionReview') }

  if (isLoading && !data) {
    return (
      <div className="flex flex-col gap-6">
        <StaffHeader title={t('nav.revisionReview')} back={back} />
        <LoadingSkeleton lines={8} />
      </div>
    )
  }

  if (error || !data?.[0]) {
    return (
      <div className="flex flex-col gap-6">
        <StaffHeader title={t('nav.revisionReview')} back={back} />
        <p role="alert" className="text-sm text-danger">
          {t('staff.review.failed', { message: error ? errorText(error) : t('detail.unknown') })}
        </p>
      </div>
    )
  }

  const [report, queue] = data
  const pending = report.pendingRevision
  const name = report.petName ?? t('common.nameUnknown', { species: speciesLabel(report.species) })
  const next = queue.find((item) => String(item.reportId) !== String(report.id))
  const type = t(report.reportType === REPORT_TYPES.FOUND ? 'staff.review.foundReport' : 'staff.review.lostReport')

  return (
    <div className="flex flex-col gap-6">
      <StaffHeader
        title={name}
        back={back}
        workload={
          pending
            ? t('staff.revisions.workbench', { type, number: pending.revisionNumber, time: formatRelativeTime(pending.updatedAt) })
            : t('staff.revisions.workbenchDone')
        }
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {pending && <ChangeComparison pending={pending} report={report} name={name} />}

          <details className="group rounded-[1.5rem] bg-panel/70 ring-1 ring-black/5">
            <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-4 font-semibold text-fg">
              {t('staff.revisions.fullReport')}
              <ChevronDown size={18} className="shrink-0 text-fg-muted transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="p-3 pt-0">
              <ReportEvidence report={report} name={name} headingId="published-report" />
            </div>
          </details>
        </div>

        <aside
          aria-label={t('staff.revisions.decisionColumn')}
          className="flex flex-col gap-5 rounded-[1.75rem] bg-seafoam p-5 shadow-card sm:p-6 xl:sticky xl:top-6"
        >
          {pending && !pending.blockedBy && <p className="text-sm font-semibold text-fg">{t('staff.revisions.whatHappens')}</p>}
          <RevisionPanel
            bare
            hideComparison
            report={report}
            viewer={viewer}
            notice={notice}
            onChanged={(message) => {
              setNotice(message)
              reload()
            }}
          />
          {!pending && (
            <div className="border-t border-brand/15 pt-5">
              {next ? (
                <Button as={Link} to={`/staff/revisions/${next.reportId}`} className="rounded-pill">
                  {t('staff.revisions.next')}
                  <ArrowRight size={15} aria-hidden="true" />
                </Button>
              ) : (
                <Button as={Link} to="/staff/revisions" variant="secondary" className="rounded-pill">
                  {t('staff.revisions.backToQueue')}
                </Button>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}

/**
 * Published beside submitted, one changed detail per row. A real table on a
 * wide screen (column headers read with every cell); on a phone each detail
 * stacks as Published then Submitted change, labelled, in the same order.
 */
function ChangeComparison({ pending, report, name }) {
  const [shown, setShown] = useState(null) // { list, index }
  const published = report.photos
  const proposed = pending.newPhotos

  return (
    <section aria-labelledby="changes-heading" className="overflow-hidden rounded-[1.75rem] bg-panel shadow-card ring-1 ring-black/5">
      <div className="border-b border-border px-5 py-4 sm:px-6">
        <h2 id="changes-heading" className="text-xl font-extrabold tracking-tight text-fg">{t('staff.revisions.whatChanged')}</h2>
        <p className="text-sm text-fg-muted">
          {pending.changes.length > 0
            ? t('staff.revisions.changedCount', { count: pending.changes.length })
            : t('staff.review.photosOnly')}
        </p>
      </div>

      {pending.changes.length > 0 && (
        <table className="w-full text-left">
          <caption className="sr-only">{t('revision.compareCaption')}</caption>
          <thead className="hidden bg-surface text-sm text-fg-muted sm:table-header-group">
            <tr>
              <th scope="col" className="w-44 px-6 py-2.5 font-semibold">{t('revision.field')}</th>
              <th scope="col" className="px-3 py-2.5 font-semibold">{t('staff.revisions.published')}</th>
              <th scope="col" className="px-6 py-2.5 font-semibold">{t('staff.revisions.proposed')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {pending.changes.map((change, index) => (
              <tr key={`${change.field}-${change.imageId ?? index}`} className="flex flex-col gap-1 px-5 py-4 align-top sm:table-row sm:p-0">
                <th scope="row" className="font-bold text-fg sm:px-6 sm:py-4">{t(`revision.fields.${change.field}`)}</th>
                <td className="text-fg-muted sm:px-3 sm:py-4">
                  <span className="block text-xs font-semibold sm:hidden">{t('staff.revisions.published')}</span>
                  {shownRevisionValue(change, change.approved)}
                </td>
                <td className="sm:px-6 sm:py-4">
                  <span className="block text-xs font-semibold text-fg-muted sm:hidden">{t('staff.revisions.proposed')}</span>
                  <span className="-mx-2 inline-block rounded-control bg-seafoam px-2 py-0.5 font-semibold text-fg">
                    {shownRevisionValue(change, change.proposed)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {proposed.length > 0 && (
        <div className="grid gap-5 border-t border-border p-5 sm:grid-cols-2 sm:p-6">
          <PhotoSet title={t('staff.revisions.publishedPhotos')} photos={published} onOpen={(index) => setShown({ list: published, index })} />
          <PhotoSet
            title={t('staff.revisions.proposedPhotos')}
            note={t('staff.revisions.privateUntil')}
            photos={proposed}
            onOpen={(index) => setShown({ list: proposed, index })}
          />
        </div>
      )}

      <PhotoLightbox
        isOpen={shown !== null}
        onClose={() => setShown(null)}
        src={shown ? shown.list[shown.index]?.url : ''}
        alt={shown ? shown.list[shown.index]?.alt || name : ''}
        index={shown?.index ?? 0}
        total={shown?.list.length ?? 1}
        onStep={(step) => setShown((current) => ({ ...current, index: (current.index + step + current.list.length) % current.list.length }))}
      />
    </section>
  )
}

function PhotoSet({ title, note, photos, onOpen }) {
  return (
    <div>
      <h3 className="font-bold text-fg">{title}</h3>
      {note && <p className="text-sm text-fg-muted">{note}</p>}
      {photos.length === 0 ? (
        <p className="mt-2 text-sm text-fg-muted">{t('ui.noPhoto')}</p>
      ) : (
        <ul className="mt-2 grid grid-cols-3 gap-2">
          {photos.map((photo, index) => (
            <li key={photo.id ?? photo.url}>
              <button type="button" onClick={() => onOpen(index)} className="block w-full overflow-hidden rounded-control">
                <img
                  src={photo.url}
                  alt={photo.alt || t('detail.photoCount', { number: index + 1, total: photos.length })}
                  loading="lazy"
                  className="aspect-square w-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
