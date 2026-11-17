import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, History, PencilLine, Undo2, XCircle } from 'lucide-react'
import { Button, PanelFrame, Textarea } from '@/components/ui'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ROLES } from '@/constants'
import { shownRevisionValue as shown } from '@/utils/revisionValues'
import { petService } from '@/services'
import { formatDateTime } from '@/utils/date'
import { useRevealWhen } from '@/utils/reveal'
import { t } from '@/i18n'
import { errorText } from '@/i18n/apiErrors'

/**
 * Changes to a published report that wait for a Pet Coordinator (V2 Phase 1).
 *
 * The approved version stays public meanwhile; this panel is the only place
 * the proposal appears, and only for the reporter, Pet Coordinators and
 * administrators (the server sends it to nobody else).
 *
 *   the reporter          what is waiting, and Withdraw
 *   a Pet Coordinator      the comparison, new photographs, Approve · Not approved…
 *                          (not on their own report), or why it cannot be approved yet
 *   an administrator       the comparison, read only
 *
 * @param {Object} props
 * @param {Object} props.report
 * @param {Object|null} props.viewer
 * @param {(message: string) => void} props.onChanged  a dictionary key for what was done
 * @param {string|null} [props.notice]
 * @param {boolean} [props.bare]  No card (the Staff revision workbench).
 * @param {boolean} [props.hideComparison]  The workbench shows the changes beside it.
 */
export function RevisionPanel({ report, viewer, onChanged, notice = null, bare = false, hideComparison = false }) {
  const [dialog, setDialog] = useState(null) // 'reject' | 'withdraw' | null
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const doneRef = useRevealWhen(Boolean(notice))

  const pending = report.pendingRevision
  const history = report.revisions ?? []
  if (!pending && history.length === 0 && !notice) return null

  const isOwner = Boolean(viewer) && viewer.id === report.reporterId
  const isCoordinator = viewer?.role === ROLES.STAFF
  const canDecide = Boolean(pending) && isCoordinator && !isOwner && !pending.blockedBy

  const act = async (action) => {
    if (action === 'reject' && !note.trim()) {
      setNoteError(true)
      return
    }
    setIsBusy(true)
    setFailure(null)
    try {
      await petService.decideRevision(report.id, action, pending, action === 'reject' ? note.trim() : null)
      setDialog(null)
      onChanged(`revision.done.${action}`)
    } catch (caught) {
      setFailure(caught instanceof Error ? caught : new Error(String(caught)))
    } finally {
      setIsBusy(false)
    }
  }

  const open = (kind) => {
    setNote('')
    setNoteError(false)
    setFailure(null)
    setDialog(kind)
  }

  return (
    <PanelFrame bare={bare} title={t('revision.title')} bodyClassName="flex flex-col gap-3" data-revision-panel={pending ? 'pending' : 'none'}>
        {pending ? (
          <>
            <p className="text-sm text-fg">
              {isOwner ? t('revision.pendingOwner') : t('revision.pendingStaff')}
            </p>
            <p className="text-xs text-fg-muted">
              {t('revision.submitted', { number: pending.revisionNumber, when: formatDateTime(pending.updatedAt) })}
            </p>

            {!hideComparison && pending.changes.length > 0 && (
              <table className="w-full text-left text-sm">
                <caption className="sr-only">{t('revision.compareCaption')}</caption>
                <thead>
                  <tr className="text-xs text-fg-muted">
                    <th scope="col" className="py-1 pr-2 font-semibold">{t('revision.field')}</th>
                    <th scope="col" className="py-1 pr-2 font-semibold">{t('revision.approved')}</th>
                    <th scope="col" className="py-1 font-semibold">{t('revision.proposed')}</th>
                  </tr>
                </thead>
                <tbody>
                  {pending.changes.map((change, index) => (
                    <tr key={`${change.field}-${change.imageId ?? index}`} className="border-t border-border align-top">
                      <th scope="row" className="py-1.5 pr-2 font-semibold text-fg">{t(`revision.fields.${change.field}`)}</th>
                      <td className="py-1.5 pr-2 text-fg-muted">{shown(change, change.approved)}</td>
                      <td className="py-1.5 text-fg">{shown(change, change.proposed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {!hideComparison && pending.newPhotos.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-semibold text-fg">
                  {t('revision.newPhotos', { count: pending.newPhotos.length })}
                </p>
                <ul className="grid grid-cols-3 gap-2">
                  {pending.newPhotos.map((photo) => (
                    <li key={photo.id}>
                      <img
                        src={photo.url}
                        alt={photo.alt || t('revision.newPhotoAlt')}
                        className="aspect-square w-full rounded-control border border-border object-cover"
                        loading="lazy"
                      />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {pending.blockedBy && (isCoordinator || viewer?.role === ROLES.ADMIN || isOwner) && (
              <p role="note" className="rounded-control border border-border bg-surface-alt px-3 py-2 text-sm text-fg">
                {t(`revision.blocked.${pending.blockedBy}`)}
              </p>
            )}

            {canDecide && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => act('approve')} isLoading={isBusy && !dialog}>
                  <Check size={16} aria-hidden="true" />
                  {t('revision.approve')}
                </Button>
                <Button variant="secondary" onClick={() => open('reject')} disabled={isBusy}>
                  <XCircle size={16} aria-hidden="true" />
                  {t('revision.rejectOpen')}
                </Button>
              </div>
            )}
            {isOwner && (
              <div className="flex flex-wrap gap-2">
                <Button as={Link} to={`/dashboard/reports/${report.id}/edit`} variant="secondary">
                  <PencilLine size={16} aria-hidden="true" />
                  {t('revision.keepEditing')}
                </Button>
                <Button variant="secondary" onClick={() => open('withdraw')} disabled={isBusy}>
                  <Undo2 size={16} aria-hidden="true" />
                  {t('revision.withdrawOpen')}
                </Button>
              </div>
            )}
          </>
        ) : (
          <p className="text-sm text-fg">{t('revision.none')}</p>
        )}

        {failure && !dialog && (
          <p role="alert" className="text-sm text-danger">
            {t('revision.failed', { message: errorText(failure) })}
          </p>
        )}
        {notice && (
          <p ref={doneRef} tabIndex={-1} role="status" className="scroll-mt-24 text-sm font-semibold text-fg outline-none">
            {t(notice)}
          </p>
        )}

        {history.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-fg-muted">
              <History size={14} aria-hidden="true" className="mr-1 inline" />
              {t('revision.history')}
            </summary>
            <ol className="mt-2 flex flex-col gap-2">
              {history.map((entry) => (
                <li key={entry.id} className="border-l-2 border-border pl-3">
                  <p className="font-semibold text-fg">
                    {t('revision.historyEntry', { number: entry.number, state: t(`revision.state.${entry.status}`) })}
                  </p>
                  <p className="text-fg-muted">
                    {formatDateTime(entry.reviewedAt ?? entry.submittedAt)}
                    {entry.reviewer ? ` · ${entry.reviewer}` : ''}
                  </p>
                  {entry.note && <p className="text-fg">{entry.note}</p>}
                </li>
              ))}
            </ol>
          </details>
        )}

      <ConfirmDialog
        isOpen={dialog !== null}
        title={dialog === 'reject' ? t('revision.rejectTitle') : t('revision.withdrawTitle')}
        confirmLabel={dialog === 'reject' ? t('revision.rejectConfirm') : t('revision.withdrawConfirm')}
        cancelLabel={t('publication.goBack')}
        tone="danger"
        isBusy={isBusy}
        error={failure}
        onCancel={() => !isBusy && setDialog(null)}
        onConfirm={() => act(dialog)}
      >
        {dialog === 'reject' ? (
          <>
            <p>{t('revision.rejectBody')}</p>
            <Textarea
              label={t('publication.reason')}
              required
              value={note}
              onChange={(event) => {
                setNote(event.target.value)
                setNoteError(false)
              }}
              error={noteError ? t('revision.noteReject') : undefined}
              rows={3}
              maxLength={255}
              hint={t('publication.reasonHint')}
            />
          </>
        ) : (
          <p>{t('revision.withdrawBody')}</p>
        )}
      </ConfirmDialog>
    </PanelFrame>
  )
}
