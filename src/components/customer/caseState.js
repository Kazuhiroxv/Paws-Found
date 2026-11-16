import { MATCH_STATUSES, PUBLICATION_STATUSES, REPORT_STATUSES, REPORT_TYPES } from '@/constants'

/**
 * One plain-language state for a report (My Paws&Found, 2026-11-16).
 *
 * A report carries several separate states, each kept apart in the data: its
 * case status (active, possible match, returned, closed), its publication
 * (in review, published, not approved, removed), a revision of a published
 * report (pending, approved, not approved) and the stage of any possible
 * match (suggested, verification requested, more information requested,
 * confirmed). Showing all of them at once was pill soup. This picks the one
 * that matters most to the reporter right now, in that order, and says it in
 * words. Nothing is merged or changed in the data.
 *
 * @param {Object} report        From the user's report list.
 * @param {Object} [context]
 * @param {Object} [context.detail]   The same report's detail (revisions).
 * @param {Object[]} [context.matches] Open pairings that include the report.
 * @returns {{ key: string, tone: 'action'|'info'|'calm'|'resolved'|'muted' }}
 *   `key` names `cases.state.<key>`.
 */
export function caseState(report, { detail = null, matches = [] } = {}) {
  const publication = report.publicationStatus
  if (publication === PUBLICATION_STATUSES.PENDING_REVIEW) return { key: 'inReview', tone: 'info' }
  if (publication === PUBLICATION_STATUSES.REJECTED) return { key: 'notApproved', tone: 'action' }
  if (publication === PUBLICATION_STATUSES.REMOVED) return { key: 'removed', tone: 'muted' }

  if (report.status === REPORT_STATUSES.RETURNED) return { key: 'returned', tone: 'resolved' }
  if (report.status === REPORT_STATUSES.CLOSED) return { key: 'closed', tone: 'muted' }

  if (matches.some((match) => match.status === MATCH_STATUSES.SUGGESTED)) return { key: 'matchAnswer', tone: 'action' }
  if (detail?.pendingRevision) return { key: 'changesWaiting', tone: 'info' }
  if (lastRevisionNotApproved(detail)) return { key: 'changesNotApproved', tone: 'action' }
  if (
    report.status === REPORT_STATUSES.POSSIBLE_MATCH ||
    matches.some((match) => [MATCH_STATUSES.VERIFICATION_REQUESTED, MATCH_STATUSES.UNDER_REVIEW].includes(match.status))
  ) {
    return { key: 'matchChecking', tone: 'info' }
  }
  return report.reportType === REPORT_TYPES.FOUND ? { key: 'waitingOwner', tone: 'calm' } : { key: 'searching', tone: 'calm' }
}

/**
 * The latest decided revision, when it was not approved and nothing newer is
 * waiting: the reporter's changes were turned down and they may want to edit
 * again. Null otherwise.
 */
export function lastRevisionNotApproved(detail) {
  if (!detail || detail.pendingRevision) return null
  const decided = (detail.revisions ?? []).filter((revision) => revision.status !== 'pending')
  const latest = decided.at(-1)
  return latest?.status === 'rejected' ? latest : null
}

/** The note a coordinator left when they did not approve a report, if any. */
export function publicationNote(detail) {
  const entry = [...(detail?.publicationHistory ?? [])].reverse().find((item) => item.state === PUBLICATION_STATUSES.REJECTED || item.state === PUBLICATION_STATUSES.REMOVED)
  return entry?.note ?? ''
}

/** The report's main photograph, if it has one. */
export function primaryPhoto(report) {
  return report?.photos?.find((photo) => photo.isPrimary) ?? report?.photos?.[0] ?? null
}
